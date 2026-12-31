# Opex AI deployment notes

## Render Web Service

Create a **Web Service** from this repository:

- Root Directory: `ai`
- Runtime: Docker
- Health Check Path: `/health`

Set the following in Render Environment (never commit secrets):

- `DATABASE_URL`: Render PostgreSQL internal connection URL
- `OPEX_AI_MODEL_BASE_URL`: trusted OpenAI-compatible API base URL
- `OPEX_AI_MODEL_NAME`: model identifier supported by that provider
- `OPEX_AI_MODEL_API_KEY`: provider key
- `OPEX_AI_MODEL_TIMEOUT_SECONDS`: optional; defaults to 45

The service creates its task table on first task read/write when DATABASE_URL is set.
Without DATABASE_URL it uses an in-memory development fallback, which loses data on restart.

## Before public launch

Do not expose the service publicly until authentication tied to the Opexnal user identity,
rate limits, request quotas, exact frontend CORS origins, abuse monitoring, and backup/
restore have been configured and tested. Keep provider and database credentials server-side.

## Current feature boundaries

- The chat endpoint uses an OpenAI-compatible chat-completions API; test the chosen provider.
- The planner only proposes steps and requires human approval; it does not execute external tools.
- Upload intake validates size, declared MIME type, and file signature. It does not scan malware
  or perform image/audio/video/document understanding.
- Web research and specialist multimodal adapters are not enabled yet.
- No provider has been selected and no credentials have been provisioned in this repository.
