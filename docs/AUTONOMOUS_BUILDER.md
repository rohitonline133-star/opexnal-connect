# Opexnal Autonomous Builder (API-free foundation)

This is a PostgreSQL-backed task runner for a small, fixed allowlist of deterministic checks. It does not call an AI provider or any external AI API.

## Supported tasks

- `db.health` — runs a read-only PostgreSQL connectivity query.
- `queue.stats` — returns builder-task counts grouped by status.

The worker does not generate code, execute shell commands, change application data, merge pull requests, apply migrations, or deploy. New task types must be reviewed and explicitly added to the server allowlist, worker, and database constraint.

## Run locally

```sh
npm run backend:migrate
npm run backend:builder
```

Required worker environment:
- `DATABASE_URL` — private PostgreSQL connection string; never commit or paste it into chat.

Optional:
- `OPEXNAL_BUILDER_POLL_MS` — polling interval, 5 seconds by default.
- `DATABASE_SSL=true` when required by the database provider.

## Deployment

A continuously running worker needs a hosting service and a PostgreSQL connection. Do not create a paid worker or change production deployment settings without the account owner's review. This code change alone does not start a worker or apply the database migration.

## Admin API

- `POST /api/v1/admin/builder/tasks` with JSON `{"taskType":"db.health","instruction":"Check database connectivity"}`
- Use `queue.stats` as the other supported `taskType`.
- `GET /api/v1/admin/builder/tasks?limit=20` lists task status and results.

Only authenticated administrator accounts can create or list tasks. A task marked `succeeded` means its specific read-only check completed; it does not mean application development work was completed.
