"""Local LoRA SFT entrypoint. Requires the optional 'training' dependencies."""
from __future__ import annotations

import argparse
import os
from pathlib import Path


def main() -> int:
    parser = argparse.ArgumentParser(description="Fine-tune a reviewed local/open-weight model.")
    parser.add_argument("--model", required=True, help="Pre-provisioned local checkpoint directory (no model downloads)")
    parser.add_argument("--train", type=Path, required=True)
    parser.add_argument("--validation", type=Path, required=True)
    parser.add_argument("--source-manifest", type=Path, required=True,
                        help="Reviewed manifest; every source must be approved for model_training.")
    parser.add_argument("--output", type=Path, default=Path("artifacts/opex-ai-lora"))
    parser.add_argument("--epochs", type=float, default=1.0)
    parser.add_argument("--learning-rate", type=float, default=1e-4)
    parser.add_argument("--max-length", type=int, default=2048)
    args = parser.parse_args()

    if os.getenv("OPEX_AI_MODEL_LICENSE_REVIEWED") != "true":
        parser.error("Set OPEX_AI_MODEL_LICENSE_REVIEWED=true only after human license review.")
    if not args.train.is_file() or not args.validation.is_file():
        parser.error("Training and validation JSONL files must both exist.")
    if not args.source_manifest.is_file():
        parser.error("--source-manifest must point to a reviewed source manifest.")
    if not Path(args.model).expanduser().is_dir():
        parser.error("--model must be a pre-provisioned local model directory.")

    # Validate data before importing heavyweight ML dependencies.
    from training.validate_dataset import validate, validate_split_isolation
    import json
    for data_path, expected_split in ((args.train, "train"), (args.validation, "validation")):
        count, errors = validate(data_path, args.source_manifest)
        if errors:
            parser.error(f"{data_path} failed validation: {'; '.join(errors[:5])}")
        if count < 2:
            parser.error(f"{data_path} needs at least two records for a meaningful run.")
        for line_no, line in enumerate(data_path.read_text(encoding="utf-8").splitlines(), 1):
            if line.strip() and json.loads(line).get("split") != expected_split:
                parser.error(
                    f"{data_path}:{line_no} must have split={expected_split!r}; "
                    "keep training and validation datasets separate."
                )

    isolation_errors = validate_split_isolation(args.train, args.validation)
    if isolation_errors:
        parser.error("; ".join(isolation_errors))

    try:
        import torch
        from datasets import load_dataset
        from peft import LoraConfig, TaskType, get_peft_model
        from transformers import (AutoModelForCausalLM, AutoTokenizer, Trainer,
                                  TrainingArguments, default_data_collator)
    except ImportError as exc:
        parser.error(f"Install optional training dependencies: pip install -e '.[training]' ({exc})")

    tokenizer = AutoTokenizer.from_pretrained(args.model, use_fast=True, local_files_only=True, trust_remote_code=False)
    if tokenizer.pad_token is None:
        tokenizer.pad_token = tokenizer.eos_token
    model = AutoModelForCausalLM.from_pretrained(
        args.model,
        torch_dtype=torch.bfloat16 if torch.cuda.is_available() else torch.float32,
        device_map="auto" if torch.cuda.is_available() else None,
        local_files_only=True,
        trust_remote_code=False,
    )
    model = get_peft_model(model, LoraConfig(
        task_type=TaskType.CAUSAL_LM, r=16, lora_alpha=32, lora_dropout=0.05,
        target_modules="all-linear",
    ))

    dataset = load_dataset("json", data_files={
        "train": str(args.train), "validation": str(args.validation)
    })

    from training.encoding import encode_assistant_only

    def tokenize(batch):
        rows = [
            encode_assistant_only(tokenizer, conversation, args.max_length)
            for conversation in batch["messages"]
        ]
        return {
            "input_ids": [row["input_ids"] for row in rows],
            "attention_mask": [row["attention_mask"] for row in rows],
            "labels": [row["labels"] for row in rows],
        }

    tokenized = dataset.map(tokenize, batched=True, remove_columns=dataset["train"].column_names)
    training_args = TrainingArguments(
        output_dir=str(args.output), num_train_epochs=args.epochs,
        learning_rate=args.learning_rate, per_device_train_batch_size=1,
        per_device_eval_batch_size=1, gradient_accumulation_steps=8,
        eval_strategy="epoch", save_strategy="epoch", logging_steps=10,
        report_to="none", bf16=torch.cuda.is_available() and torch.cuda.is_bf16_supported(),
    )
    trainer = Trainer(model=model, args=training_args,
                      train_dataset=tokenized["train"],
                      eval_dataset=tokenized["validation"],
                      data_collator=default_data_collator)
    trainer.train()
    trainer.save_model(str(args.output))
    tokenizer.save_pretrained(str(args.output))
    print(f"Saved adapter/checkpoint to {args.output}. Evaluate before production use.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
