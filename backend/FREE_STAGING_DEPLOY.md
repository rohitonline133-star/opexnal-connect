# Opexnal API — free staging deployment

This guide prepares the existing first-party Express API for a **free staging deployment**. It is not a production hosting guarantee.

## Architecture

- API: Render free Node.js web service, deployed from this repository using `render.yaml`.
- Database: Neon free PostgreSQL project; copy its pooled connection string into Render as `DATABASE_URL`.
- App: remains separate. After the API is deployed, configure the app's server-side `OPEXNAL_API_URL` to the Render HTTPS origin (or the appropriate API base URL setting in the app host).

## Before creating the service

1. Create a PostgreSQL database in Neon on its free plan and copy the pooled connection string. Keep it private.
2. Generate two independent random secrets, each at least 32 characters: `JWT_SECRET` and `OTP_PEPPER`.
3. In Render, create a Blueprint from this repository and select the `render.yaml` configuration.
4. Enter the secret environment values when prompted. Do not put secrets in GitHub, source code, screenshots, or chat.
5. Wait for the first deploy, then check `https://YOUR-RENDER-SERVICE.onrender.com/health`. It should return HTTP 200 only after the database is connected.

## Database initialization

For manual database initialization, run the SQL files in this exact order using a trusted PostgreSQL SQL console. The Render Blueprint start command is `npm run backend:start`, which invokes the migration runner before starting the API; confirm the deployment logs show each migration as applied.

1. `backend/schema.sql`
2. `backend/migrations/20261022_first_party_security_social.sql`
3. `backend/migrations/20261104_account_recovery.sql`
4. `backend/migrations/20261106_post_archive.sql`
5. `backend/migrations/20261106_post_like_visibility.sql`
6. `backend/migrations/20261201_email_signup_otp.sql`
7. `backend/migrations/20261202_username_case_insensitive.sql`
8. `backend/migrations/20261213_twilio_phone_verification.sql`

The last migration deliberately stops if usernames differ only by case. Resolve any duplicate accounts before applying it. Take a database export before applying migrations.

## Important free-tier limitations

- Render free web services sleep after 15 minutes without inbound traffic; waking can take about a minute.
- Render free services have an ephemeral filesystem. This blueprint places media under `/tmp`, so uploaded files are temporary and can disappear on restart, sleep, or redeploy. Do not use this configuration for real user media.
- The API now supports transactional email through Resend's HTTPS API, so it does not need SMTP ports on Render. Add `RESEND_API_KEY` and `RESEND_FROM` in Render. Verify a sending domain with the email provider before sending OTPs to real users. The provider's free quota is limited; check its current pricing and usage dashboard.
- Free hosting is for development/testing, not a dependable production social network. No uptime, backup, media durability, or high-traffic guarantee is provided here.
- Rate limiting is currently process-local; do not treat this as production abuse protection.

## Required server environment

- `DATABASE_URL`: Neon PostgreSQL pooled connection string.
- `JWT_SECRET`: unique random secret, 32+ characters.
- `OTP_PEPPER`: separate unique random secret, 32+ characters.
- `CORS_ORIGINS`: exact trusted browser origins, comma-separated. Do not use a wildcard with credentials.
- `PUBLIC_WEB_URL`: exact public app URL used to build password-reset links.
- `RESEND_API_KEY`: server-only transactional email API key.
- `RESEND_FROM`: verified sender, for example `Opexnal <noreply@your-verified-domain>`.
- `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_VERIFY_SERVICE_SID`: Twilio Verify credentials, stored only on the API service. Phone verification returns 503 until all three are configured.

Never expose any of these values in `VITE_*` variables or frontend code.
