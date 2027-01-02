# OPEX LLM — from-scratch research model

This directory contains an actual decoder-only Transformer language model initialized with random weights. It does not download, call, wrap, or depend on Ollama, another model, or an external AI API. Training produces OPEX-owned checkpoint weights from a corpus supplied by the project owner.

## Current status

- Architecture and training/inference code: implemented in this branch.
- Model weights: NOT YET TRAINED. No training corpus or GPU run is included in this repository change.
- This is a small research baseline, not human-level intelligence and not yet suitable as Opexnal's production assistant.
- The byte tokenizer is multilingual-safe at UTF-8 byte level but inefficient. A dedicated subword tokenizer and larger licensed corpus are future milestones.

## Requirements

Python 3.10+ and PyTorch 2.2+. Install PyTorch using its official OS/GPU selector, then install requirements.txt. A CUDA-capable GPU is recommended; CPU mode is available for tiny smoke tests but slow.

## Prepare data

Create a UTF-8 text file containing text you own or are licensed to use. Exclude personal data, passwords, API keys, private messages, and production database exports. Deduplicate and clean the data, document source licences, and retain held-out validation data. The trainer uses a sequential 90/10 byte split.

## Train from random initialization

From this directory run:

    python train.py --data ./data/approved-corpus.txt --out ./artifacts/opex-gpt-small.pt --steps 5000 --batch-size 16 --block-size 256

Defaults are intentionally small for a first experiment. Adjust model size only after measuring GPU memory. Training reports train/validation loss and validation perplexity. Falling training loss alone is not proof of useful intelligence; evaluate on held-out prompts.

## Generate

    python generate.py --checkpoint ./artifacts/opex-gpt-small.pt --prompt Opexnal --new-tokens 120

## Next milestones

1. Add a dedicated tokenizer and documented multilingual, legally usable corpus.
2. Add Hindi/English, reasoning, factuality, safety, and instruction-following benchmarks.
3. Scale dimensions and training only after GPU memory and throughput measurements.
4. Add supervised instruction tuning and safety evaluation using curated examples.
5. Export versioned model artifacts and integrate behind a secured inference service. Do not give the model direct database or shell access.

No paid compute is provisioned by this code. GPU rental, billing, and production deployment require separate account-owner review.
