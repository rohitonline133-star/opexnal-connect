# Opex LLM — Opexnal's private language model

**Product/model name: Opex LLM.** This first release is a branded inference runtime, not a newly trained foundation model. It connects Opexnal to a privately hosted Ollama instance running an open-weight base model such as `qwen3:4b`. It connects Opexnal to a privately hosted Ollama instance running an open-weight model such as `qwen3:4b`.

## Components

- `backend/llm-server.js`: separate Express service for authenticated AI chat.
- `backend/opexnal-llm-core.js`: strict input validation and server-owned system prompt.
- `tests/opexnal-llm.test.ts`: validation and prompt tests.

## Local development

1. Install Ollama on a computer you control.
2. Download the selected model using the Ollama application/CLI, for example `ollama pull qwen3:4b`.
3. Start Ollama and keep its API bound to localhost or a private network. Do not expose port 11434 to the public internet.
4. Configure the LLM service environment:
   - `DATABASE_URL`: private PostgreSQL connection string (server-side secret only).
   - `JWT_SECRET` or `OPEXNAL_JWT_SECRET`: same signing secret as the Opexnal API, at least 32 characters.
   - `OPEXNAL_LLM_BASE_URL`: private Ollama URL, default `http://127.0.0.1:11434`.
   - `OPEXNAL_LLM_MODEL`: model tag, default `qwen3:4b`.
   - `OPEXNAL_LLM_CORS_ORIGINS`: comma-separated exact Opexnal web origins.
   - `PORT`: service port, default 4100.
5. Start with `npm run llm:start`.

The gateway verifies Opexnal JWT issuer/audience, checks the active database session, limits requests to 10 per user per minute, accepts only bounded user/assistant chat messages, and never accepts client-supplied system prompts, model names, tool calls, or SQL. It does not store chat content.

## API

- `GET /health`: non-sensitive service health.
- `POST /api/v1/ai/chat`: requires `Authorization: Bearer <Opexnal access token>`.
- Request: `{ "messages": [{ "role": "user", "content": "..." }] }`.
- Response: `{ "answer": "...", "model": "Opex LLM", "baseModel": "qwen3:4b", "provider": "private-ollama" }`.

## Limits and rollout

- This service does not train new model weights or guarantee 24x7 uptime.
- Local inference requires a computer/server with enough RAM/compute and electricity.
- The in-memory rate limiter is per process; multi-instance production needs shared rate-limit storage.
- Keep Ollama private; use a private network between gateway and model host.
- Do not deploy or connect production secrets until the repository checks pass and the account owner reviews hosting, costs, backups, and access.
- The service has not been deployed by this change.
