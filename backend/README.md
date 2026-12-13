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
- GET/POST /api/v1/messages/conversations; GET/POST/DELETE /api/v1/messages/:conversationId; member/read/reaction endpoints.
- GET /health. For WebSocket access, POST /api/v1/auth/websocket-ticket and connect to /ws?ticket=<single-use-ticket>; tickets expire in 30 seconds and can be consumed once.

## Deployment boundary

The frontend and API are separate processes. Deploy the API on a Node.js host that supports WebSocket connections and configure OPEXNAL_API_URL on the web server to the API's fixed origin. The TanStack server proxies /api/v1/* requests to that configured origin. The current Vercel environment has not been configured with this API URL, and several legacy data modules still need migration to first-party endpoints; this is not a completed production migration.

## Not yet production complete

- Email verification uses the configured SMTP server and expiring, single-use hashed tokens. Password reset is email-only; phone OTP/SMS delivery is not implemented. Recovery intake records a request but does not verify ownership, send a notification, or restore account access; a staffed review workflow and operator tooling are still required.
- Durable access sessions and revocation are implemented; refresh-token rotation is not implemented, and access tokens expire after one hour.
- WebSocket authorization uses one-time tickets bound to a currently active server-side session; it only broadcasts messages created through authenticated REST routes.
- Rate limiting is process-local, not distributed. Add Redis rate limiting, stricter request validation, media storage, integration tests, monitoring, backups, and load testing before public launch.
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

## Dynamic welcome photos

The welcome page requests three fresh, high-content-filter Unsplash photos when it opens (mountain landscape, lake scenery, and a travel portrait). The API key is read only by the backend from `UNSPLASH_ACCESS_KEY`; never add it to a `VITE_*` variable or commit it to Git. Add the key as a secret environment variable on the Render API service. If the key is missing or the provider is unavailable, the page keeps the supplied reference artwork instead of showing broken images. The UI credits each photographer and links to Unsplash.

Unsplash API demo applications are rate-limited to 50 API requests per hour; three photos are requested per page opening. Production use requires Unsplash approval for a higher limit and compliance with its attribution and hotlinking guidelines.

## First-party media

Media uploads use the API's local `MEDIA_STORAGE_DIR` volume, enforce file-size and MIME/signature checks, and store ownership metadata in PostgreSQL. Private media uses short-lived HMAC-signed URLs. The volume must be backed up and has not been load-tested; use durable object storage for a larger production deployment.
