import httpx

from app.settings import get_settings


class ModelNotConfiguredError(RuntimeError):
    """Raised when no server-side model provider has been configured."""


class ModelProviderError(RuntimeError):
    """Raised when the configured model provider cannot complete a request."""


async def generate_text(prompt: str) -> str:
    """Call an OpenAI-compatible chat completion endpoint.

    Provider credentials remain server-side. This gateway deliberately supports
    only a configured base URL and never accepts a URL from the API caller.
    """
    settings = get_settings()
    if not all(
        [settings.model_base_url, settings.model_name, settings.model_api_key]
    ):
        raise ModelNotConfiguredError("No model provider is configured.")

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
            timeout=settings.model_timeout_seconds,
            follow_redirects=False,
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
