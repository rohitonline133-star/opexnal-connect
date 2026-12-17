# Opex AI deployment notes

## Render Web Service

Create a new **Web Service** from this repository and set:

- Root Directory: `ai`
- Runtime: Docker
- Health Check Path: `/health`

Set secrets in Render's environment settings, not in Git:

- `OPEX_AI_MODEL_BASE_URL`: trusted OpenAI-compatible API base URL
- `OPEX_AI_MODEL_NAME`: model identifier supported by that provider
- `OPEX_AI_MODEL_API_KEY`: provider key
- `OPEX_AI_MODEL_TIMEOUT_SECONDS`: optional, defaults to 45

Do not enable public access until authentication, rate limits, request quotas,
and exact frontend CORS origins have been configured.

## Important current limitations

- Task records are in memory and disappear on restart; use PostgreSQL before production.
- The planner creates proposals only. It does not yet execute tools.
- Image, audio, video, document, and web search adapters are not implemented yet.
- The model gateway uses an OpenAI-compatible chat-completions contract; verify
  compatibility with the selected provider before deployment.
- No provider has been selected or credentials configured in this repository.
