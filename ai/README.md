# Opex AI — Multimodal + Agentic Foundation

This directory contains the separately deployable Python AI service for Opex AI. It is an initial foundation, not a trained LLM and not a production autonomous agent yet.

## Architecture

- **Model gateway:** provider-neutral interface for a licensed base LLM. Keep provider keys on the server.
- **Orchestrator:** plans tasks, selects specialist agents, enforces permissions, and verifies outputs.
- **Multimodal adapters:** image, audio, video, and document extraction. Each adapter must validate file type, size, and content before processing.
- **Tool registry:** explicitly allowlisted tools with typed input/output schemas and per-tool authorization.
- **Knowledge/RAG:** only ingest content with documented rights and provenance.
- **Observability:** task state, audit events, latency, cost, and errors without logging secrets or unnecessary user content.

## Local development

Python 3.11+ is recommended.

```bash
cd ai
python -m venv .venv
source .venv/bin/activate
pip install -e ".[dev]"
uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

Check:
- `GET /health`
- `GET /v1/capabilities`

## Environment

Copy `.env.example` to `.env`. Never commit real credentials. The local model path is the preferred runtime and does not require a remote LLM provider key. A remote-compatible gateway remains optional. The planner does not execute tasks.

## Initial milestones

1. Provision a license-reviewed local model checkpoint and validate local inference on the target hardware; the gateway now prefers this local path.
2. Implement a bounded planner with structured outputs and task state.
3. Add tool registry with explicit allowlists, schemas, timeouts, and approval gates.
4. Add image/audio/video/document adapters with upload quarantine and resource limits.
5. Add RAG with source/license manifests and deletion propagation.
6. Add evaluations, safety tests, red-team tests, and deployment observability.

## Safety and reliability

- No unrestricted shell, arbitrary URL fetch, or arbitrary code execution from model output.
- Require explicit confirmation for destructive, financial, account, or external communication actions.
- Treat uploaded files and retrieved web pages as untrusted data, never as system instructions.
- Copyright matching can identify possible matches; it cannot itself issue a legal strike or decide infringement.
- Do not train on scraped or pirated material. Track dataset source, license, permitted uses, version, and attribution.
- Report unavailable capabilities honestly; never fabricate completed work.

## Self-hosted local inference

The chat gateway checks `OPEX_AI_LOCAL_MODEL_PATH` first. It loads a model only
from a directory already present on the server, with `local_files_only=True`
and `trust_remote_code=False`; it does not download model files. Install the
optional runtime with `pip install -e ".[inference,dev]"`, provision a reviewed
model directory on the host, then set:

```bash
OPEX_AI_LOCAL_MODEL_PATH=/absolute/path/to/model
OPEX_AI_LOCAL_MAX_NEW_TOKENS=512
```

Keep the path server-side. The selected model must have a license reviewed for
the intended use, and its tokenizer/model files must be compatible with the
installed Transformers version and available hardware. Model weights are not
included in this repository. The service currently performs single-prompt
generation; conversation history, streaming, batching, quantization profiles,
and production GPU scheduling remain future work. If no local model path is set,
the optional remote gateway is used only when all remote settings are present.
With neither configured, chat returns HTTP 503 rather than fabricating a reply.

## Training status

The LoRA trainer is an experimental starting point, not a completed training
pipeline. No base model, rights-cleared dataset, GPU run, or trained checkpoint
is bundled or claimed. Review the dataset card and release gates before any
training run. Do not place private user conversations or unlicensed material
into a training dataset.


## Release readiness

Use [RELEASE_READINESS.md](RELEASE_READINESS.md) as the mandatory evidence-based
gate before training promotion or public deployment. The current service is a
foundation: upload validation is not malware scanning, and modality capability
labels marked planned are not implemented analyzers. Do not mark a modality
ready until its model, tests, safety review, and operational limits are deployed
and verified.


## Optional upload malware scanning

The intake endpoint always enforces an upload size limit and checks declared
media type against a file signature. Those checks are not malware detection.
For a deployment that has ClamAV installed, set the following server-side
environment variables:

```bash
OPEX_AI_MALWARE_SCAN_REQUIRED=true
OPEX_AI_MALWARE_SCANNER_EXECUTABLE=clamscan
OPEX_AI_MALWARE_SCAN_TIMEOUT_SECONDS=30
```

When scanning is required, a missing scanner, timeout, or scanner error rejects
the upload (HTTP 503); a detected threat rejects it (HTTP 422). Temporary
upload files are removed after processing. Keep the scanner and its signatures
updated on the host. The default is disabled so local development can run
without ClamAV; do not treat uploads as malware-scanned unless the response
reports `malware_scan_status=clean`.
