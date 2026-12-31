# Dataset source manifest

A non-empty `license` string is not proof of permission. Keep one source entry
for every `source_id` used in a training/evaluation JSONL file. The validator
requires an explicit `review_status: approved`, a `model_training` allowed-use
entry, a rights holder, a permission-evidence reference, and a collection date.
Approval is a project governance record, not legal advice or a guarantee that
the rights evidence is sufficient.

Copy `source_manifest.example.json`, replace every example value with
verifiable evidence, and have an authorized reviewer assess the exact source
and intended use. Do not mark a source approved merely to make validation pass.

Run:

```bash
python -m training.validate_dataset data/train.jsonl data/validation.jsonl data/test.jsonl \
  --source-manifest training/source_manifest.json \
  --check-split-isolation data/train.jsonl data/validation.jsonl data/test.jsonl
```

The validator checks metadata consistency and explicit review state. It cannot
independently verify a license, permission document, source ownership, privacy
basis, or legal conclusion. Human review remains mandatory.
