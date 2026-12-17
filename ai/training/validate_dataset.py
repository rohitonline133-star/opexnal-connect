"""Validate Opex AI JSONL chat data before any training run."""
from __future__ import annotations

import argparse
import json
from pathlib import Path

ALLOWED_ROLES = {"system", "user", "assistant"}
REQUIRED_META = {"source_id", "license", "split"}
ALLOWED_SPLITS = {"train", "validation", "test"}


def validate(path: Path) -> tuple[int, list[str]]:
    errors: list[str] = []
    count = 0
    seen: set[str] = set()
    try:
        lines = path.read_text(encoding="utf-8").splitlines()
    except OSError as exc:
        return 0, [f"Cannot read {path}: {exc}"]
    for line_no, line in enumerate(lines, 1):
        if not line.strip():
            continue
        count += 1
        try:
            item = json.loads(line)
        except json.JSONDecodeError as exc:
            errors.append(f"line {line_no}: invalid JSON ({exc.msg})")
            continue
        if not isinstance(item, dict):
            errors.append(f"line {line_no}: record must be an object")
            continue
        missing = REQUIRED_META - item.keys()
        if missing:
            errors.append(f"line {line_no}: missing provenance fields {sorted(missing)}")
        if item.get("split") not in ALLOWED_SPLITS:
            errors.append(f"line {line_no}: split must be one of {sorted(ALLOWED_SPLITS)}")
        if not isinstance(item.get("source_id"), str) or not item.get("source_id", "").strip():
            errors.append(f"line {line_no}: source_id must be a non-empty string")
        if not isinstance(item.get("license"), str) or not item.get("license", "").strip():
            errors.append(f"line {line_no}: license/permission must be documented")
        messages = item.get("messages")
        if not isinstance(messages, list) or not messages:
            errors.append(f"line {line_no}: messages must be a non-empty array")
            continue
        for message in messages:
            if not isinstance(message, dict) or message.get("role") not in ALLOWED_ROLES:
                errors.append(f"line {line_no}: each message needs an allowed role")
                break
            if not isinstance(message.get("content"), str) or not message["content"].strip():
                errors.append(f"line {line_no}: message content must be non-empty text")
                break
        if not any(message.get("role") == "assistant" for message in messages if isinstance(message, dict)):
            errors.append(f"line {line_no}: conversation must include an assistant response")
        fingerprint = json.dumps(messages, ensure_ascii=False, sort_keys=True)
        if fingerprint in seen:
            errors.append(f"line {line_no}: duplicate conversation")
        seen.add(fingerprint)
    if count == 0:
        errors.append("dataset is empty")
    return count, errors


def validate_split_isolation(train_path: Path, validation_path: Path) -> list[str]:
    """Reject identical conversations appearing in both training and validation."""
    def fingerprints(path: Path) -> set[str]:
        values: set[str] = set()
        for line in path.read_text(encoding="utf-8").splitlines():
            if not line.strip():
                continue
            try:
                item = json.loads(line)
            except json.JSONDecodeError:
                continue
            if isinstance(item, dict) and isinstance(item.get("messages"), list):
                values.add(json.dumps(item["messages"], ensure_ascii=False, sort_keys=True))
        return values

    try:
        overlap = fingerprints(train_path) & fingerprints(validation_path)
    except OSError as exc:
        return [f"Cannot compare train/validation files: {exc}"]
    if overlap:
        return [f"{len(overlap)} conversation(s) appear in both train and validation splits"]
    return []


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("files", nargs="+", type=Path)
    args = parser.parse_args()
    failed = False
    for path in args.files:
        count, errors = validate(path)
        print(f"{path}: {count} records; {len(errors)} issue(s)")
        for error in errors:
            print(f"  - {error}")
        failed |= bool(errors)
    return 1 if failed else 0


if __name__ == "__main__":
    raise SystemExit(main())
