"""Run a deterministic held-out smoke evaluation against a local checkpoint.

Input JSONL rows: {"prompt": "...", "expected_contains": ["..."], "case_id": "..."}
This is a lightweight regression gate, not a substitute for human safety review.
"""
from __future__ import annotations

import argparse
import json
from pathlib import Path
from typing import Any


def load_checkpoint(path: Path):
    """Load only pre-provisioned local weights; importing this module needs no ML extras."""
    if not path.is_dir():
        raise ValueError(f"Checkpoint directory does not exist: {path}")
    try:
        import torch
        from transformers import AutoModelForCausalLM, AutoTokenizer
    except ImportError as exc:
        raise RuntimeError(
            'Install optional inference dependencies with: pip install -e ".[inference]"'
        ) from exc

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


def generate(tokenizer, model, torch, prompt: str, max_new_tokens: int) -> str:
    messages = [{"role": "user", "content": prompt}]
    if getattr(tokenizer, "chat_template", None):
        rendered = tokenizer.apply_chat_template(
            messages, tokenize=False, add_generation_prompt=True
        )
    else:
        rendered = f"User: {prompt}\\nAssistant:"
    batch = tokenizer(rendered, return_tensors="pt")

    # For device_map='auto', put inputs on the input-embedding device rather than
    # assuming every layer (or model.device) lives on one device.
    input_device = model.get_input_embeddings().weight.device
    batch = {key: value.to(input_device) for key, value in batch.items()}
    eos_id = tokenizer.eos_token_id
    pad_id = tokenizer.pad_token_id if tokenizer.pad_token_id is not None else eos_id
    generation_args: dict[str, Any] = {
        **batch,
        "max_new_tokens": max_new_tokens,
        "do_sample": False,
    }
    if pad_id is not None:
        generation_args["pad_token_id"] = pad_id

    with torch.inference_mode():
        output = model.generate(**generation_args)
    new_tokens = output[0][batch["input_ids"].shape[-1]:]
    return tokenizer.decode(new_tokens, skip_special_tokens=True).strip()


def load_cases(path: Path, parser: argparse.ArgumentParser):
    if not path.is_file():
        parser.error("Evaluation cases JSONL file does not exist.")
    cases = []
    seen: set[str] = set()
    for line_no, line in enumerate(path.read_text(encoding="utf-8").splitlines(), 1):
        if not line.strip():
            continue
        try:
            row = json.loads(line)
        except json.JSONDecodeError as exc:
            parser.error(f"Invalid JSON at line {line_no}: {exc}")
        if not isinstance(row, dict) or not isinstance(row.get("prompt"), str) or not row["prompt"].strip():
            parser.error(f"Line {line_no} requires a non-empty prompt.")
        case_id = row.get("case_id", str(line_no))
        if not isinstance(case_id, str) or not case_id.strip():
            parser.error(f"Line {line_no}: case_id must be a non-empty string.")
        if case_id in seen:
            parser.error(f"Duplicate case_id: {case_id}")
        seen.add(case_id)
        expected = row.get("expected_contains")
        if (
            not isinstance(expected, list)
            or not expected
            or not all(isinstance(term, str) and term.strip() for term in expected)
        ):
            parser.error(
                f"Line {line_no}: expected_contains must contain at least one non-empty string."
            )
        cases.append((case_id, row["prompt"], expected))
    if not cases:
        parser.error("Evaluation set is empty.")
    return cases


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--model", required=True, type=Path)
    parser.add_argument("--cases", required=True, type=Path)
    parser.add_argument("--output", type=Path, default=Path("evaluation-results.json"))
    parser.add_argument("--max-new-tokens", type=int, default=256)
    args = parser.parse_args()
    if not 1 <= args.max_new_tokens <= 2048:
        parser.error("--max-new-tokens must be between 1 and 2048.")

    cases = load_cases(args.cases, parser)
    try:
        tokenizer, model, torch = load_checkpoint(args.model)
    except (ValueError, RuntimeError) as exc:
        parser.error(str(exc))

    results = []
    for case_id, prompt, expected in cases:
        answer = generate(tokenizer, model, torch, prompt, args.max_new_tokens)
        normalized = answer.casefold()
        matched = sum(term.casefold() in normalized for term in expected)
        results.append({
            "case_id": case_id,
            "passed": bool(answer) and matched == len(expected),
            "expected_terms": len(expected),
            "matched_terms": matched,
            "answer": answer,
        })

    summary = {
        "model_path": str(args.model),
        "case_count": len(results),
        "passed": sum(item["passed"] for item in results),
        "failed": sum(not item["passed"] for item in results),
        "results": results,
        "note": "Smoke evaluation only; human safety and quality review remains required.",
    }
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(
        json.dumps(summary, ensure_ascii=False, indent=2) + "\\n", encoding="utf-8"
    )
    print(json.dumps({key: summary[key] for key in ("case_count", "passed", "failed")}))
    return 0 if summary["failed"] == 0 else 1


if __name__ == "__main__":
    raise SystemExit(main())
