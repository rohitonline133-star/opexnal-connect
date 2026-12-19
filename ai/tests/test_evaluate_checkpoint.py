import json
from pathlib import Path

import pytest

from training.evaluate_checkpoint import load_cases


def test_load_cases_accepts_valid_held_out_case(tmp_path: Path):
    path = tmp_path / "cases.jsonl"
    path.write_text(
        json.dumps({
            "case_id": "case-1",
            "prompt": "नमस्ते",
            "expected_contains": ["नमस्ते"],
        }, ensure_ascii=False) + "\n",
        encoding="utf-8",
    )
    import argparse

    cases = load_cases(path, argparse.ArgumentParser())
    assert cases == [("case-1", "नमस्ते", ["नमस्ते"])]


@pytest.mark.parametrize("expected", [[], [""], "answer", [1]])
def test_load_cases_rejects_empty_or_invalid_expected_terms(tmp_path: Path, expected):
    path = tmp_path / "invalid.jsonl"
    path.write_text(
        json.dumps({"prompt": "question", "expected_contains": expected}) + "\n",
        encoding="utf-8",
    )
    import argparse

    with pytest.raises(SystemExit):
        load_cases(path, argparse.ArgumentParser())


def test_load_cases_rejects_non_string_case_id(tmp_path: Path):
    path = tmp_path / "invalid-id.jsonl"
    path.write_text(
        json.dumps({
            "case_id": 123,
            "prompt": "question",
            "expected_contains": ["answer"],
        }) + "\n",
        encoding="utf-8",
    )
    import argparse

    with pytest.raises(SystemExit):
        load_cases(path, argparse.ArgumentParser())
