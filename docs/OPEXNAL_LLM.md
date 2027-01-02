# OPEX LLM — Opexnal's independent language-model project

OPEX LLM now has a separate from-scratch research model in ml/opex_llm. It is a decoder-only Transformer initialized with random weights, trained on a supplied UTF-8 corpus, and able to save and load its own checkpoint. It does not require Ollama, a pretrained model, or an external AI provider API.

## From-scratch model

See ml/opex_llm/README.md for requirements, dataset safety, training, generation, and research milestones.

Current status:
- Architecture, byte-level tokenizer, training loop, checkpointing, and generation code: committed to this branch.
- Trained model weights: NOT YET CREATED. No approved training corpus or GPU training run has been supplied or completed.
- The initial implementation is a small research baseline, not human-level intelligence and not ready to replace a production assistant.
- A dedicated multilingual subword tokenizer, larger licensed corpus, instruction tuning, benchmark suite, and independent safety evaluation remain future work.

## Existing private chat gateway

The existing backend/llm-server.js is a separate experimental gateway. It currently targets a privately hosted Ollama-compatible endpoint and a configured base model. It is NOT the runtime for the new from-scratch OPEX checkpoint and must not be described as proof that OPEX model weights have been trained.

The gateway validates bounded chat input, verifies Opexnal JWTs and active sessions, applies a per-process rate limit, and does not store chat content. Its deployment and schema compatibility require separate verification.

## Security and rollout

- Never put database URLs, JWT secrets, API keys, private messages, or production database exports into training data or model prompts.
- Keep model inference private and do not give the model direct database, shell, or deployment access.
- Use only data the project owner owns or is licensed to use; document provenance and remove personal data.
- Training compute, billing, production credentials, and deployment require separate account-owner review.
- No GPU has been rented, no model weights have been trained, and no production deployment has been performed by this change.
