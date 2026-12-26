# Opex AI LLM Training

This directory defines the first owned-model training workflow. It does not download a model, start a paid GPU job, or run training automatically.

## Staged plan

1. **Model and license review** — select a base checkpoint only after reviewing its license, usage restrictions, provenance, tokenizer, supported languages, and hardware requirements.
2. **Dataset governance** — accept only original, licensed, or public-domain data with documented provenance and permission. Remove personal/sensitive data, deduplicate, quality-filter, and create train/validation/test splits with contamination checks.
3. **Baseline evaluation** — record the unmodified model's scores on held-out Hindi, English, coding, reasoning, factuality, and safety tests.
4. **Supervised fine-tuning (SFT)** — begin with a small LoRA/QLoRA experiment; compare against the baseline and retain checkpoints only when evaluation improves without unacceptable regressions.
5. **Preference optimization** — consider DPO or another preference method only after a reviewed, high-quality preference dataset exists.
6. **Independent serving** — package the resulting checkpoint for inference on Opexnal-controlled compute. No external model API is required by this design.
7. **From-scratch pretraining** — a separate future program requiring a tokenizer, model architecture, large rights-cleared corpus, distributed GPU compute, checkpointing, and a substantial budget. Fine-tuning is not the same as pretraining.

## Current status

- Training design and governance: documented.
- Model selected: no.
- Dataset approved: no.
- GPU compute provisioned: no.
- Training run: not started.
- Trained Opex AI checkpoint: does not exist yet.

## Dataset format

Use JSONL with one conversation per line, for example:

```json
{"messages":[{"role":"user","content":"नमस्ते"},{"role":"assistant","content":"नमस्ते! मैं Opex AI हूँ।"}],"source_id":"licensed-or-original-source-001","license":"CC-BY-4.0","split":"train"}
```

Every record must have traceable source metadata. Do not include scraped copyrighted books, private messages, credentials, or personal data without valid permission.

## Training stack

- PyTorch + Hugging Face Transformers for model loading and training.
- PEFT (LoRA/QLoRA) for parameter-efficient experiments.
- TRL for SFT and, later, preference optimization.
- A reproducible, pinned environment and recorded dataset/model revisions.

See the upstream documentation:
- https://huggingface.co/docs/transformers
- https://huggingface.co/docs/peft
- https://huggingface.co/docs/trl

## Promotion gates

A checkpoint must not become the production default until it passes:
- Dataset provenance and license review.
- Held-out benchmark comparison against the baseline.
- Hindi/English quality and instruction-following checks.
- Safety, privacy, and prompt-injection tests.
- Model-card, version, and rollback documentation.

## SFT encoding safeguards

The trainer uses the tokenizer chat template's assistant-span mask. User and
system tokens, plus padding, are excluded from the loss. Training stops if the
selected template does not expose assistant generation masks or a record has
no assistant tokens; do not disable this check to make an incompatible model
run. Train/validation files must carry their matching split labels and must
not contain identical conversations across the two splits.

## Offline checkpoint evaluation

A small starter set of original Hindi/English smoke cases is provided at
`evaluation_cases.example.jsonl`. Copy it and expand it with reviewed,
representative held-out prompts before evaluating a real model. Keep evaluation
cases separate from training data.

After a reviewed checkpoint is available and the optional inference
dependencies are installed, run from the `ai` directory:

```bash
pip install -e ".[inference]"
python -m training.evaluate_checkpoint \
  --model /absolute/path/to/local-checkpoint \
  --cases training/evaluation_cases.example.jsonl \
  --output artifacts/evaluation-results.json
```

The runner loads only local files, disables remote model code, generates
deterministically, and exits non-zero if a case fails. The starter set is only
a smoke test; substring checks are not a comprehensive benchmark and must
not be treated as proof of safety or production readiness.


## Full train/validation/test split audit

Before a dataset is approved, validate each JSONL split independently and
compare all three files for exact conversation overlap:

```bash
python -m training.validate_dataset \
  data/train.jsonl data/validation.jsonl data/test.jsonl \
  --check-split-isolation data/train.jsonl data/validation.jsonl data/test.jsonl
```

This catches exact duplicate conversations across the three partitions. It does
not detect paraphrases, near-duplicates, benchmark contamination, or establish
that a source license grants model-training rights. Those require separate
automated and human review. Keep a source manifest with the original source
location, rights holder, license/permission evidence, allowed uses, collection
date, dataset revision, and reviewer decision for every source.


## Enforced source approval manifest

Use `source_manifest.example.json` as a structure-only template. Replace all
placeholder fields with evidence references and obtain an authorized human
review before setting `review_status` to `approved`. The dataset validator
can now enforce that each record's `source_id` exists in the manifest, its
license string matches, the source is approved, and `model_training` is an
allowed use:

```bash
python -m training.validate_dataset \
  data/train.jsonl data/validation.jsonl data/test.jsonl \
  --source-manifest training/source_manifest.json \
  --check-split-isolation data/train.jsonl data/validation.jsonl data/test.jsonl
```

This is a provenance workflow gate, not a legal determination. It cannot
verify the underlying permission evidence or guarantee that a license permits
a particular training use. Human rights review remains required.


## Training command (approval-gated)

The trainer now requires a source manifest and validates both train and
validation records against it before importing the ML stack. Every referenced
source must be explicitly reviewed as approved and allow `model_training`.

```bash
OPEX_AI_MODEL_LICENSE_REVIEWED=true python -m training.train_lora \
  --model /absolute/path/to/reviewed-local-checkpoint \
  --train data/train.jsonl \
  --validation data/validation.jsonl \
  --source-manifest training/source_manifest.json \
  --output artifacts/opex-ai-lora
```

Set the model review environment variable only after a human has reviewed the
exact model revision and license. The command does not download weights or
provision compute. Do not use the example manifest as an approved manifest.
