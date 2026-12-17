import asyncio
from functools import lru_cache
from pathlib import Path

import httpx

from app.settings import get_settings


class ModelNotConfiguredError(RuntimeError):
    """Raised when no local model or server-side provider is configured."""


class ModelProviderError(RuntimeError):
    """Raised when the configured model cannot complete a request."""


@lru_cache(maxsize=1)
def _load_local_model(model_path: str):
    """Load only an already-present local model; never download model files."""
    try:
        import torch
        from transformers import AutoModelForCausalLM, AutoTokenizer
    except ImportError as exc:
        raise ModelProviderError(
            "Install the optional local-inference dependencies to use a local model."
        ) from exc

    path = Path(model_path).expanduser()
    if not path.is_dir():
        raise ModelProviderError("Configured local model directory does not exist.")
    try:
        tokenizer = AutoTokenizer.from_pretrained(
            str(path), local_files_only=True, trust_remote_code=False
        )
        model = AutoModelForCausalLM.from_pretrained(
            str(path),
            local_files_only=True,
            trust_remote_code=False,
            torch_dtype="auto",
            device_map="auto",
        )
        model.eval()
        return tokenizer, model, torch
    except Exception as exc:
        raise ModelProviderError("The local model could not be loaded.") from exc


def _generate_local(model_path: str, prompt: str, max_new_tokens: int) -> str:
    tokenizer, model, torch = _load_local_model(model_path)
    messages = [{"role": "user", "content": prompt}]
    if getattr(tokenizer, "chat_template", None):
        rendered = tokenizer.apply_chat_template(
            messages, tokenize=False, add_generation_prompt=True
        )
    else:
        rendered = f"User: {prompt}\nAssistant:"
    inputs = tokenizer(rendered, return_tensors="pt")
    input_device = model.get_input_embeddings().weight.device
    inputs = {key: value.to(input_device) for key, value in inputs.items()}
    try:
        with torch.inference_mode():
            output = model.generate(
                **inputs,
                max_new_tokens=max_new_tokens,
                do_sample=False,
                pad_token_id=(
                    tokenizer.pad_token_id
                    if tokenizer.pad_token_id is not None
                    else tokenizer.eos_token_id
                ),
            )
        generated = output[0][inputs["input_ids"].shape[-1]:]
        answer = tokenizer.decode(generated, skip_special_tokens=True).strip()
    except Exception as exc:
        raise ModelProviderError("Local model generation failed.") from exc
    if not answer:
        raise ModelProviderError("The local model returned an empty response.")
    return answer


async def generate_text(prompt: str) -> str:
    """Prefer self-hosted local inference; use a provider only if configured."""
    settings = get_settings()
    if settings.local_model_path:
        return await asyncio.to_thread(
            _generate_local,
            settings.local_model_path,
            prompt,
            settings.local_max_new_tokens,
        )

    if not all([settings.model_base_url, settings.model_name, settings.model_api_key]):
        raise ModelNotConfiguredError("No local model or model provider is configured.")

    base_url = settings.model_base_url.rstrip("/")
    if not base_url.endswith("/chat/completions"):
        base_url = f"{base_url}/chat/completions"
    payload = {
        "model": settings.model_name,
        "messages": [{"role": "user", "content": prompt}],
        "temperature": 0.2,
    }
    headers = {"Authorization": f"Bearer {settings.model_api_key}"}
    try:
        async with httpx.AsyncClient(
            timeout=settings.model_timeout_seconds, follow_redirects=False
        ) as client:
            response = await client.post(base_url, json=payload, headers=headers)
            response.raise_for_status()
            data = response.json()
        content = data["choices"][0]["message"]["content"]
        if not isinstance(content, str) or not content.strip():
            raise ModelProviderError("The model returned an empty response.")
        return content.strip()
    except (httpx.HTTPError, KeyError, IndexError, TypeError, ValueError) as exc:
        raise ModelProviderError("The model provider request failed.") from exc
