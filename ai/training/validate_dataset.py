"""Validate Opex AI JSONL chat data before any training run."""
from __future__ import annotations

import argparse
import json
from datetime import date
from itertools import combinations
from pathlib import Path

ALLOWED_ROLES = {"system", "user", "assistant"}
REQUIRED_META = {"source_id", "license", "split"}
ALLOWED_SPLITS = {"train", "validation", "test"}


def _fingerprint(messages: list) -> str:
    return json.dumps(messages, ensure_ascii=False, sort_keys=True)


def load_source_manifest(path: Path) -> tuple[dict[str, dict], list[str]]:
    """Load reviewed source metadata; approval is an explicit project gate, not legal advice."""
    errors: list[str] = []
    try:
        payload = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as exc:
        return {}, [f"Cannot read source manifest {path}: {exc}"]
    if not isinstance(payload, dict) or not isinstance(payload.get("sources"), list):
        return {}, ["source manifest must be an object with a sources array"]

    sources: dict[str, dict] = {}
    required = {
        "source_id", "source_name", "source_reference", "rights_holder",
        "license", "permission_evidence", "allowed_uses", "collected_at",
        "reviewer", "review_status",
    }
    for index, source in enumerate(payload["sources"], 1):
        if not isinstance(source, dict):
            errors.append(f"source manifest entry {index}: must be an object")
            continue
        missing = required - source.keys()
        if missing:
            errors.append(f"source manifest entry {index}: missing fields {sorted(missing)}")
            continue
        source_id = source.get("source_id")
        if not isinstance(source_id, str) or not source_id.strip():
            errors.append(f"source manifest entry {index}: source_id must be non-empty")
            continue
        source_id = source_id.strip()
        if source_id in sources:
            errors.append(f"source manifest entry {index}: duplicate source_id {source_id}")
            continue
        for field in ("source_name", "source_reference", "rights_holder", "license",
                      "permission_evidence", "reviewer"):
            if not isinstance(source.get(field), str) or not source[field].strip():
                errors.append(f"source {source_id}: {field} must be non-empty")
        allowed_uses = source.get("allowed_uses")
        if not isinstance(allowed_uses, list) or not allowed_uses or not all(
            isinstance(value, str) and value.strip() for value in allowed_uses
        ):
            errors.append(f"source {source_id}: allowed_uses must be a non-empty string array")
        try:
            date.fromisoformat(source.get("collected_at", ""))
        except (TypeError, ValueError):
            errors.append(f"source {source_id}: collected_at must be an ISO date")
        if source.get("review_status") not in {"pending", "approved", "rejected"}:
            errors.append(f"source {source_id}: review_status must be pending, approved, or rejected")
        sources[source_id] = source
    if not sources:
        errors.append("source manifest contains no sources")
    return sources, errors


def validate(path: Path, source_manifest: Path | None = None) -> tuple[int, list[str]]:
    errors: list[str] = []
    count = 0
    seen: set[str] = set()
    reviewed_sources: dict[str, dict] = {}
    if source_manifest is not None:
        reviewed_sources, manifest_errors = load_source_manifest(source_manifest)
        errors.extend(manifest_errors)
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
        if source_manifest is not None:
            record_source_id = item.get("source_id")
            source = reviewed_sources.get(record_source_id) if isinstance(record_source_id, str) else None
            if source is None:
                errors.append(f"line {line_no}: source_id is missing from source manifest")
            else:
                if source.get("review_status") != "approved":
                    errors.append(f"line {line_no}: source {item.get('source_id')} is not approved")
                allowed_uses = source.get("allowed_uses")
                if not isinstance(allowed_uses, list) or "model_training" not in allowed_uses:
                    errors.append(f"line {line_no}: source {item.get('source_id')} does not allow model_training")
                if item.get("license") != source.get("license"):
                    errors.append(f"line {line_no}: record license does not match source manifest")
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
        "--source-manifest",
        type=Path,
        help="Require every record to map to an explicitly approved source with model_training permission.",
    )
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
        count, errors = validate(path, args.source_manifest)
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
