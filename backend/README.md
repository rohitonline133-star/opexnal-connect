# Opexnal Connect — independent API

First-party Node.js/Express API with PostgreSQL persistence, JWT access tokens, and WebSocket notifications. No Supabase Auth or database SDK is used by this backend.

## Local setup

Requirements: Node.js 22+, PostgreSQL 15+.

1. Copy .env.example to .env and set DATABASE_URL and a unique JWT_SECRET of at least 32 characters.
2. Configure transactional email using either SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, SMTP_FROM or the HTTPS provider RESEND_API_KEY and RESEND_FROM. The Resend sender domain must be verified. Set PUBLIC_WEB_URL for password-reset links. Generate a separate random OTP_PEPPER with at least 32 characters and keep it only in the API server's secret environment. Never place it in VITE_ variables or client bundles. Signup deliberately returns 503 and creates no account if secure OTP or email delivery is not configured.
3. Install dependencies at repository root with npm install.
4. Create a PostgreSQL database and run: psql "$DATABASE_URL" -f backend/schema.sql
   psql "$DATABASE_URL" -f backend/migrations/20261022_first_party_security_social.sql
   psql "$DATABASE_URL" -f backend/migrations/20261104_account_recovery.sql
   psql "$DATABASE_URL" -f backend/migrations/20261106_post_archive.sql
   psql "$DATABASE_URL" -f backend/migrations/20261106_post_like_visibility.sql
   psql "$DATABASE_URL" -f backend/migrations/20261201_email_signup_otp.sql
   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f backend/migrations/20261202_username_case_insensitive.sql
   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f backend/migrations/20261214_event_outbox.sql
   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f backend/migrations/20261215_shared_api_rate_limits.sql
   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f backend/migrations/20261216_age_appropriate_account_controls.sql
   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f backend/migrations/20261216_message_requests.sql
5. Start the API with npm run backend:start; health check: GET http://localhost:4000/health.



### Username uniqueness migration

The `20261202_username_case_insensitive.sql` migration creates a unique index on `lower(username)`, so usernames that differ only by letter case cannot be registered as separate accounts. Run it after the base schema and preceding migrations, before enabling public signup on an existing database. The migration intentionally stops if existing accounts contain case-only duplicate usernames; resolve those records deliberately before rerunning it. Do not remove the preflight check or bypass the unique index.

The startup migration runner applies this migration after the base schema and preceding migrations. For an already-running Render database, confirm the index exists before considering the migration complete:

```sql
SELECT indexname
FROM pg_indexes
WHERE tablename = 'users'
  AND indexname = 'users_username_lower_unique_idx';
```

This is a read-only verification query. If the preflight detects case-only duplicates, the migration runner stops and the API deployment will fail rather than silently weakening username uniqueness. Resolve duplicates deliberately, then redeploy. Do not expose database credentials or add broad public IP access just to run migrations.

### Shared API rate limiting

The API uses PostgreSQL-backed fixed-window rate-limit buckets so signup, login, OTP, recovery, password reset, reporting and search limits are shared across API instances. Bucket identifiers are SHA-256 digests; raw email addresses, account identifiers and IP addresses are not stored in the rate-limit table. The migration runner applies `20261215_shared_api_rate_limits`. Expired bucket rows should be pruned periodically as part of database maintenance. This removes the previous per-process-only limitation for configured database-backed routes; it does not replace edge-level abuse protection or monitoring.

## Endpoints

- POST /api/v1/auth/signup — username/email/password registration (password hashed using Node scrypt); requires SMTP delivery, server-only OTP_PEPPER (32+ random characters), and a 13+ date of birth. Sends a 6-digit email OTP; plaintext OTP is never stored.
- POST /api/v1/auth/verify-signup-otp — verifies the 6-digit signup email OTP (5-minute expiry, single-use, 3 attempts); OTP is HMAC-hashed in PostgreSQL.
- POST /api/v1/auth/resend-signup-otp — rate-limited resend for unverified signup email addresses (60-second cooldown).
- POST /api/v1/auth/login — returns a short-lived HS256 JWT only after email verification.
- GET /api/v1/auth/me, POST /api/v1/auth/logout.
- POST /api/auth/recovery/request and POST /api/auth/recovery/status — persist a recovery intake and track it with a private bearer ticket ID. Account identifiers are stored as keyed HMAC hashes and ticket IDs as SHA-256 hashes; tracking tickets expire after 90 days. Requests are not automatic account restoration.
- GET /api/v1/posts/feed, POST /api/v1/posts.
- GET/POST /api/v1/stories — stories expire after 24 hours.
- GET /api/v1/reels — video posts.
- GET/POST /api/v1/messages/conversations; new first-contact messages create pending requests with a required 1–500 character intro.
- GET /api/v1/messages/requests; POST /api/v1/messages/requests/:requestId/accept and /decline. Only the recipient can view or respond; a conversation is created after acceptance.
- GET/POST/DELETE /api/v1/messages/:conversationId; member/read/reaction endpoints.
- GET /health. For WebSocket access, POST /api/v1/auth/websocket-ticket and connect to /ws?ticket=<single-use-ticket>; tickets expire in 30 seconds and can be consumed once.

## Deployment boundary

The frontend and API are separate processes. Deploy the API on a Node.js host that supports WebSocket connections and configure OPEXNAL_API_URL on the web server to the API's fixed origin. The TanStack server proxies /api/v1/* requests to that configured origin. The current Vercel environment has not been configured with this API URL, and several legacy data modules still need migration to first-party endpoints; this is not a completed production migration.

## Not yet production complete

- Email verification uses the configured SMTP server and expiring, single-use hashed tokens. Password reset is email-only; phone OTP/SMS delivery is not implemented. Recovery intake records a request but does not verify ownership, send a notification, or restore account access; a staffed review workflow and operator tooling are still required.
- Durable access sessions and revocation are implemented; refresh-token rotation is not implemented, and access tokens expire after one hour.
- WebSocket authorization uses one-time tickets bound to a currently active server-side session; it only broadcasts messages created through authenticated REST routes.
- API rate limiting uses shared PostgreSQL fixed-window buckets for configured routes; edge-level abuse protection, periodic expired-bucket cleanup, monitoring and load tests are still required. Stricter request validation, durable object storage, integration tests and backup/restore drills also remain before public launch.
- Never commit .env or production credentials.

## Web deployment and API proxy

The TanStack web server proxies `/api/*` to the API using the server-only `OPEXNAL_API_URL` environment variable. For a Vercel web deployment, set `OPEXNAL_API_URL` to the public HTTPS origin of the separately deployed Node API, and set `PUBLIC_WEB_URL` to the exact HTTPS origin of the web app. Leave `VITE_OPEXNAL_API_URL` blank to use the same-origin proxy. Do not point a browser at a Docker-only hostname such as `api:4000`.

The self-hosted Compose setup uses `OPEXNAL_API_URL=http://api:4000` internally and a same-origin web proxy. For free Render hosting, use the Resend HTTPS API variables `RESEND_API_KEY` and `RESEND_FROM`; Render free services block outbound SMTP ports. The default `VITE_OPEXNAL_API_URL` is blank. For a public deployment, use HTTPS and configure trusted reverse-proxy/TLS settings before exposing the API. Vercel does not run the long-lived Express/WebSocket process or PostgreSQL; those need a separate host and managed/persistent database/media storage.

## First administrator

New accounts receive the `user` role. The app does not allow users to promote themselves. After verifying the intended owner account, an operator with database access must grant the first administrator role manually, for example:

```sql
UPDATE users SET role = 'admin' WHERE email = 'owner@example.com';
```

Replace the example email with the verified owner account. Do not expose database credentials in the web app or commit them to Git.

## First-party media

Media uploads use the API's local `MEDIA_STORAGE_DIR` volume, enforce file-size and MIME/signature checks, and store ownership metadata in PostgreSQL. Private media uses short-lived HMAC-signed URLs. The volume must be backed up and has not been load-tested; use durable object storage for a larger production deployment.


## Transactional event delivery

The API writes `message.created` events to PostgreSQL `opexnal_event_outbox` in the
same transaction as the message row. This prevents a committed message from losing
its event when the process exits between the two writes.

Apply the new `20261214_event_outbox` migration through `npm run backend:migrate`.
Run the publisher as a separate Render Background Worker using `npm run backend:outbox`. Do not create the worker until the HTTPS consumer adapter has been deployed and tested.
Configure these server-only variables on that worker:

- `DATABASE_URL`: the same PostgreSQL database used by the API.
- `OUTBOX_WEBHOOK_URL`: HTTPS URL of the authenticated polyglot event consumer.
- `OUTBOX_WEBHOOK_SECRET`: independent random secret with at least 32 characters.
- Optional: `OUTBOX_POLL_MS` (default 1500), `OUTBOX_BATCH_SIZE` (default 10),
  and `OUTBOX_MAX_ATTEMPTS` (default 12).

Each delivery includes the versioned event envelope and HMAC-SHA256 signature headers
(`x-opexnal-event-timestamp`, `x-opexnal-event-signature`, `x-opexnal-event-id`).
The consumer must verify the signature using a constant-time comparison, reject stale
timestamps, and use `opexnal_event_inbox` with a unique (consumer_name,event_id) key
inside the same transaction as its side effect. HTTP 2xx acknowledges delivery;
non-2xx responses are retried with exponential backoff. After the configured attempt
limit, events are marked dead-lettered for operator review and replay.

Do not expose the webhook secret to the browser. Do not deploy the publisher until a
real HTTPS consumer endpoint is available and its signature/idempotency tests pass.
