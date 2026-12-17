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

Copy `.env.example` to `.env`. Never commit real credentials. The first scaffold deliberately does not require an LLM provider key and does not claim to execute tasks.

## Initial milestones

1. Add a server-side model gateway and select a base model after license, hardware, latency, and cost review.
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
