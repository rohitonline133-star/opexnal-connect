import json
from pathlib import Path

from training.validate_dataset import validate


def _record(source_id="source-1"):
    return {
        "messages": [
            {"role": "user", "content": "नमस्ते"},
            {"role": "assistant", "content": "नमस्ते!"},
        ],
        "source_id": source_id,
        "license": "original-authorized",
        "split": "train",
    }


def test_valid_dataset_passes(tmp_path: Path):
    path = tmp_path / "valid.jsonl"
    path.write_text(json.dumps(_record(), ensure_ascii=False) + "\n", encoding="utf-8")
    count, errors = validate(path)
    assert count == 1
    assert errors == []


def test_missing_provenance_is_rejected(tmp_path: Path):
    record = _record()
    del record["license"]
    path = tmp_path / "missing.jsonl"
    path.write_text(json.dumps(record) + "\n", encoding="utf-8")
    _, errors = validate(path)
    assert any("provenance" in error for error in errors)


def test_duplicate_conversations_are_rejected(tmp_path: Path):
    path = tmp_path / "duplicate.jsonl"
    row = json.dumps(_record())
    path.write_text(row + "\n" + row + "\n", encoding="utf-8")
    _, errors = validate(path)
    assert any("duplicate" in error for error in errors)


def test_invalid_json_is_rejected(tmp_path: Path):
    path = tmp_path / "bad.jsonl"
    path.write_text("{not-json}\n", encoding="utf-8")
    _, errors = validate(path)
    assert any("invalid JSON" in error for error in errors)


def test_cross_split_duplicate_conversations_are_rejected(tmp_path: Path):
    from training.validate_dataset import validate_split_isolation

    train = tmp_path / "train.jsonl"
    validation = tmp_path / "validation.jsonl"
    train.write_text(json.dumps(_record(), ensure_ascii=False) + "\n", encoding="utf-8")
    validation_record = _record()
    validation_record["split"] = "validation"
    validation.write_text(
        json.dumps(validation_record, ensure_ascii=False) + "\n",
        encoding="utf-8",
    )
    errors = validate_split_isolation(train, validation)
    assert any("both train and validation" in error for error in errors)


def test_conversation_without_assistant_response_is_rejected(tmp_path: Path):
    record = _record()
    record["messages"] = [{"role": "user", "content": "question"}]
    path = tmp_path / "no-assistant.jsonl"
    path.write_text(json.dumps(record, ensure_ascii=False) + "\n", encoding="utf-8")
    _, errors = validate(path)
    assert any("assistant response" in error for error in errors)


def test_duplicates_across_any_dataset_splits_are_rejected(tmp_path: Path):
    from training.validate_dataset import validate_all_split_isolation

    paths = {}
    for split in ("train", "validation", "test"):
        path = tmp_path / f"{split}.jsonl"
        record = _record()
        record["split"] = split
        if split == "test":
            record["messages"] = [
                {"role": "user", "content": "different question"},
                {"role": "assistant", "content": "different answer"},
            ]
        path.write_text(json.dumps(record, ensure_ascii=False) + "\\n", encoding="utf-8")
        paths[split] = path

    errors = validate_all_split_isolation(paths)
    assert any("train and validation" in error for error in errors)
