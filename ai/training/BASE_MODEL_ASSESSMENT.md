# Opex AI base-model candidate assessment

## Initial prototype candidate (not production-approved)

- Repository: `Qwen/Qwen3-0.6B`
- Publisher: Qwen team
- Model type: 0.6B-parameter text causal language model
- Model-card licence label: Apache-2.0
- Published context length: 32,768 tokens
- Model card claims support for 100+ languages/dialects.
- The model card explicitly warns that Transformers versions below 4.51.0 fail to recognize the Qwen3 architecture.

Primary model card: https://huggingface.co/Qwen/Qwen3-0.6B
Primary model config: https://huggingface.co/Qwen/Qwen3-0.6B/blob/main/config.json

## Why this is only a prototype candidate

This small model is useful for validating the local inference, dataset, LoRA and evaluation pipeline at modest scale. Its size is not a claim of production-grade reasoning, coding, factuality, Hindi quality, safety, or multimodal capability. It is text-only and does not fulfil Opex AI's planned image/audio/video scope by itself.

## Approval gates before provisioning

1. An adult project owner must review the exact repository revision, full Apache-2.0 licence text, model card, notices and any applicable policies.
2. Record an immutable model revision and verify the downloaded files/checksums against that revision.
3. Confirm available hardware and memory before downloading weights or starting training.
4. Use only an original, licensed, or public-domain dataset with documented permission and provenance.
5. Run the baseline evaluation suite before any fine-tuning.
6. Do not deploy publicly until privacy, authentication, rate limits, abuse controls, safety evaluation and rollback are reviewed.

## Current decision

Candidate identified for a low-cost engineering prototype only. It has **not** been downloaded, license-approved, trained, or deployed. No compute or paid service has been provisioned.
