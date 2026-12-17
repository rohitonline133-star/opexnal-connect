# Opex AI model release gates

A training run is an experiment, not an automatic production release.

- Review the base model license and acceptable-use terms before downloading or training.
- Keep dataset source, permission/license, collection method, and revision metadata.
- Exclude credentials, private messages, personal data without valid permission, and unlicensed copyrighted corpora.
- Keep validation/test sets separate from training and do not tune against test answers.
- Compare the trained adapter against the unmodified base model on fixed evaluations.
- Test Hindi and English instruction following, factuality, code quality, prompt injection resistance, privacy leakage, and harmful-output handling.
- Require human review and a rollback-capable versioned artifact before serving users.
- Do not expose a public inference endpoint until authentication, quotas, rate limits, logging, abuse handling, backups, and privacy controls are configured.

The sample trainer is a starting point, not a production-grade distributed training system. Hardware sizing, model-specific LoRA target modules, memory use, and tokenizer/chat-template compatibility must be validated for the selected checkpoint.
