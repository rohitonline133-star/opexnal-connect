# OPEX LLM — from-scratch research model

This project includes an actual decoder-only Transformer language model initialized with random weights. It does not download, call, wrap, or depend on Ollama, another model, or an external AI API. Training produces OPEX-owned checkpoint weights from an approved corpus supplied by the project owner.

## Current status

- Transformer architecture, UTF-8 byte tokenizer, training loop, checkpointing, generation code and CPU architecture tests: implemented in this branch.
- Model weights: NOT YET TRAINED. No approved training corpus or GPU training run has been supplied or completed.
- This is a small research baseline, not human-level intelligence and not ready to replace a production assistant.
- The byte tokenizer is multilingual-safe at UTF-8 byte level but inefficient. A dedicated subword tokenizer and larger licensed corpus are future milestones.

## Requirements

Python 3.10+ and PyTorch 2.2+. Install PyTorch using its official OS/GPU selector, then install requirements.txt. A CUDA-capable GPU is recommended; CPU mode is available for tiny smoke tests but slow.

## Prepare a safe corpus

Put only documents you own or are licensed to use in a local folder, as .txt or .md files. Do not include personal data, passwords, API keys, private messages, or production database exports. Review copyright/licensing and source quality before training.

From this directory:

    python prepare_corpus.py --input ./data/raw --out-dir ./data/prepared

The script removes exact duplicate documents, skips symlinks and unsupported file types, shuffles deterministically, and separates whole documents into train and validation files. It does not download data from the internet.

## Train from random initialization

    python train.py --data ./data/prepared/train.txt --validation-data ./data/prepared/validation.txt --out ./artifacts/opex-gpt-small.pt --steps 5000 --batch-size 16 --block-size 256

Defaults are intentionally small for a first experiment. Adjust dimensions only after measuring GPU memory. Training reports train/validation loss and validation perplexity. Falling training loss alone is not proof of useful intelligence; evaluate on held-out prompts.

## Generate

    python generate.py --checkpoint ./artifacts/opex-gpt-small.pt --prompt Opexnal --new-tokens 120

## Tests

    python -m unittest -v test_model.py

The tests cover forward/loss behavior, causal attention, and context-length validation. The GitHub Actions workflow also runs these tests on CPU.

## Research milestones

1. Replace the byte tokenizer with a dedicated multilingual subword tokenizer.
2. Build a documented, legally usable, high-quality Hindi/English corpus at a scale appropriate to the target model.
3. Add held-out Hindi/English, reasoning, factuality, safety, and instruction-following benchmarks.
4. Scale dimensions and training only after GPU memory and throughput measurements.
5. Add supervised instruction tuning and safety evaluation using curated examples.
6. Export versioned model artifacts and integrate behind a secured inference service. Do not give the model direct database or shell access.

No paid compute is provisioned by this code. GPU rental, billing, production credentials, and deployment require separate account-owner review.
