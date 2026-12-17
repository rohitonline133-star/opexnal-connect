# Opex AI release readiness checklist

This checklist is a release gate, not a claim that the service is production-ready.
Every item must have evidence attached to a specific release.

## Model and legal review

- [ ] Select a base model after checking the exact revision, license text, attribution, use restrictions, and redistribution obligations.
- [ ] Record the model repository, immutable revision, license snapshot, reviewer, review date, and approved deployment purposes.
- [ ] Confirm the intended model can run on the target hardware without downloading code or enabling remote custom code.
- [ ] Record tokenizer and inference-library compatibility.
- [ ] Do not treat an upstream license label or model card as legal approval.

## Dataset governance

- [ ] Keep a source manifest with source URL/owner, rights evidence, license, allowed purposes, acquisition date, reviewer, and dataset revision.
- [ ] Exclude personal data, credentials, private messages, and confidential material unless there is a valid, documented basis and appropriate safeguards.
- [ ] Run schema/provenance validation, exact deduplication, train/validation/test split isolation, and near-duplicate/benchmark-contamination review.
- [ ] Record data retention, deletion, correction, and opt-out procedures where applicable.
- [ ] Keep test/evaluation prompts out of training data.

## Training and evaluation

- [ ] Record hardware, driver/runtime versions, package lock, random seeds, hyperparameters, and source revisions.
- [ ] Run a baseline before fine-tuning and compare the candidate against it.
- [ ] Evaluate Hindi and English, instruction following, factuality, coding, robustness, privacy, and safety.
- [ ] Run human review on representative outputs and document known failure modes.
- [ ] Preserve reproducible checkpoints and rollback instructions.
- [ ] Never promote a checkpoint based only on substring smoke tests.

## Multimodal readiness

- [ ] Image: licensed vision model, OCR policy, image safety and prompt-injection tests.
- [ ] Audio: speech recognition and speech generation models, consent/privacy review, and audio abuse tests.
- [ ] Video: bounded frame extraction, duration limits, resource quotas, and temporal evaluation.
- [ ] Documents: safe parsing, malware scanning, archive-bomb defenses, and untrusted-content isolation.
- [ ] Each modality must have its own model/version, evaluation suite, resource limits, and explicit capability status.
- [ ] Upload signature checks alone are not malware scanning or content understanding.

## Agent and tool safety

- [ ] Tool registry is allowlisted and each tool has typed schemas, least-privilege credentials, timeouts, quotas, and audit events.
- [ ] Model output cannot invoke arbitrary shell, arbitrary code, or unrestricted network access.
- [ ] Require explicit approval for external communication, account changes, destructive operations, and financial actions.
- [ ] Treat tool results, uploads, retrieved pages, and documents as untrusted input.
- [ ] Test prompt injection, data exfiltration, authorization bypass, replay, and rate limiting.

## Production operations

- [ ] Configure exact CORS origins, TLS, authentication, authorization, secrets management, and rate limits.
- [ ] Add malware scanning/quarantine before any uploaded file is retained or processed.
- [ ] Add metrics, redacted logs, alerting, backups, restore tests, incident response, and cost/usage limits.
- [ ] Run dependency, container, API, and infrastructure security scans.
- [ ] Complete adult/guardian-supported legal and security review before public launch.
- [ ] Verify deployment health and rollback on the actual target environment.

## Current repository state

The repository contains an initial text LLM gateway, a bounded proposal-only planner,
media upload metadata/signature validation, and experimental dataset/training/evaluation
utilities. No trained checkpoint, production multimodal analyzer, malware scanner,
fully authorized tool executor, or production deployment is claimed.


- [ ] Validate every dataset record against `training/source_manifest.json` using `--source-manifest`; reject pending/rejected sources and sources without explicit `model_training` permission.
- [ ] Independently inspect the evidence referenced by each source manifest entry; the validator cannot determine legal sufficiency.
