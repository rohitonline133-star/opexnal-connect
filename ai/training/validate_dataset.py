"""Validate Opex AI JSONL chat data before any training run."""
from __future__ import annotations

import argparse
import json
from itertools import combinations
from pathlib import Path

ALLOWED_ROLES = {"system", "user", "assistant"}
REQUIRED_META = {"source_id", "license", "split"}
ALLOWED_SPLITS = {"train", "validation", "test"}


def _fingerprint(messages: list) -> str:
    return json.dumps(messages, ensure_ascii=False, sort_keys=True)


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
        valid_messages = True
        for message in messages:
            if not isinstance(message, dict) or message.get("role") not in ALLOWED_ROLES:
                errors.append(f"line {line_no}: each message needs an allowed role")
                valid_messages = False
                break
            if not isinstance(message.get("content"), str) or not message["content"].strip():
                errors.append(f"line {line_no}: message content must be non-empty text")
                valid_messages = False
                break
        if not valid_messages:
            continue
        if not any(message["role"] == "assistant" for message in messages):
            errors.append(f"line {line_no}: conversation must include an assistant response")
        fingerprint = _fingerprint(messages)
        if fingerprint in seen:
            errors.append(f"line {line_no}: duplicate conversation")
        seen.add(fingerprint)
    if count == 0:
        errors.append("dataset is empty")
    return count, errors


def _fingerprints(path: Path) -> set[str]:
    values: set[str] = set()
    for line in path.read_text(encoding="utf-8").splitlines():
        if not line.strip():
            continue
        try:
            item = json.loads(line)
        except json.JSONDecodeError:
            continue
        if isinstance(item, dict) and isinstance(item.get("messages"), list):
            values.add(_fingerprint(item["messages"]))
    return values


def validate_split_isolation(train_path: Path, validation_path: Path) -> list[str]:
    """Reject identical conversations appearing in train and validation."""
    try:
        overlap = _fingerprints(train_path) & _fingerprints(validation_path)
    except OSError as exc:
        return [f"Cannot compare train/validation files: {exc}"]
    if overlap:
        return [f"{len(overlap)} conversation(s) appear in both train and validation splits"]
    return []


def validate_all_split_isolation(split_paths: dict[str, Path]) -> list[str]:
    """Reject duplicate conversations across every supplied named split."""
    errors: list[str] = []
    fingerprints: dict[str, set[str]] = {}
    for split, path in split_paths.items():
        try:
            fingerprints[split] = _fingerprints(path)
        except OSError as exc:
            errors.append(f"Cannot read {split} split {path}: {exc}")
    for (left_name, left), (right_name, right) in combinations(fingerprints.items(), 2):
        overlap = left & right
        if overlap:
            errors.append(
                f"{len(overlap)} conversation(s) appear in both {left_name} and {right_name} splits"
            )
    return errors


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("files", nargs="+", type=Path)
    parser.add_argument(
        "--check-split-isolation",
        nargs=3,
        metavar=("TRAIN", "VALIDATION", "TEST"),
        type=Path,
        help="Also compare all three split files for exact conversation duplicates.",
    )
    args = parser.parse_args()
    failed = False
    for path in args.files:
        count, errors = validate(path)
        print(f"{path}: {count} records; {len(errors)} issue(s)")
        for error in errors:
            print(f"  - {error}")
        failed |= bool(errors)
    if args.check_split_isolation:
        split_paths = dict(zip(("train", "validation", "test"), args.check_split_isolation))
        isolation_errors = validate_all_split_isolation(split_paths)
        for error in isolation_errors:
            print(f"  - {error}")
        failed |= bool(isolation_errors)
    return 1 if failed else 0


if __name__ == "__main__":
    raise SystemExit(main())
