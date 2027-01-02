# Opexnal Autonomous Builder (foundation)

This worker is a durable, database-backed task runner. It is intentionally review-first:
- Tasks are stored in PostgreSQL, not in process memory.
- PostgreSQL row locks with `FOR UPDATE SKIP LOCKED` prevent two workers from claiming the same task.
- Failed tasks retry with bounded exponential backoff; missing provider configuration blocks the task instead of looping forever.
- Worker leases expire after five minutes. A replacement worker can safely reclaim an abandoned task; the AI request itself has a two-minute timeout.
- Task creation and status/event transitions are committed atomically.
- The first supported task type is `ai.plan`. It generates an engineering plan only.
- It does **not** execute generated commands, modify source files, merge pull requests, run migrations, or deploy. Those actions require a separately reviewed implementation.

## Run locally

```sh
npm run backend:migrate
npm run backend:builder
```

Required worker environment:
- `DATABASE_URL` — private PostgreSQL connection string; never commit or paste it into chat.
- `OPEXNAL_AI_API_KEY` — provider key stored only as a private environment variable.
- `OPEXNAL_AI_MODEL` — exact model identifier supported by the configured provider.
Optional:
- `OPEXNAL_AI_BASE_URL` — defaults to the OpenAI-compatible API base URL.
- `OPEXNAL_BUILDER_POLL_MS` — polling interval, 5 seconds by default.
- `DATABASE_SSL=true` when required by the database provider.

## Deploy on Render

Create a **Background Worker** linked to this repository and branch, with:
- Build command: `npm install --omit=dev --no-audit --no-fund`
- Start command: `npm run backend:builder`
- Private environment variables listed above, reusing the API's database connection without exposing it.
- Same region as the PostgreSQL database.

Render background workers are continuously running services and do not have a free compute instance. Do not create or deploy this service until the account owner has reviewed the current price. The existing API and production database are not changed by this document.

## Verification\n\nThe pull request workflow runs Node syntax checks for the API, migration runner and worker, then runs the repository test suite. A green CI run is required before review; no production migration or deployment is performed by CI.\n\n## API

Admin-only routes:
- `POST /api/v1/admin/builder/tasks` with JSON `{"instruction":"..."}`
- `GET /api/v1/admin/builder/tasks?limit=20`

Plans are saved in the task result and remain in `succeeded` state for human review; that status means the plan was generated, not that the requested engineering work was completed.
