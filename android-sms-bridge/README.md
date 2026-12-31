# Opexnal SMS Bridge (Android)

OTP-only Android companion for a Jio SIM phone. This is not a general SMS gateway and cannot send arbitrary messages.

## Backend setup (Render)

Set these environment variables on the existing Opexnal backend service:
- `DATABASE_URL`: PostgreSQL connection string.
- `JWT_SECRET`: existing Opexnal API secret (32+ random characters).
- `OPEXNAL_OTP_PEPPER`: existing OTP HMAC secret (32+ random characters). This also derives the AES-256-GCM key used to encrypt queued OTPs; keep it stable and secret.
- `OPEXNAL_SMS_BRIDGE_ENROLLMENT_SECRET`: a separate random secret of at least 32 characters. Enter it once in the Android app to pair the phone.

Deploy the branch/PR to the Render backend and ensure its start command runs `node backend/migrate.js && node backend/server.js` (or the repository's `npm run backend:start`). The migration runner registers `20261231_jio_sim_sms_bridge`.

## Pair and operate

1. Install the debug APK from the GitHub Actions artifact `opexnal-sms-bridge-debug`.
2. Open the app, enter the HTTPS Render API URL, a device name, and the enrollment secret; tap **Pair this phone**. The one-time device token is stored in app-private preferences.
3. Tap **Grant SMS permission** and explicitly allow Android's SEND_SMS permission.
4. Tap **Start OTP service**. Keep the app open and the phone powered on, connected to the internet, and able to send SMS.
5. An app/client requests a code with `POST /api/v1/auth/phone-otp/request` and JSON `{"phone":"+919876543210"}`. Indian 10-digit mobile numbers are also normalized to +91.
6. The user verifies with `POST /api/v1/auth/phone-otp/verify` and JSON `{"phone":"+919876543210","code":"123456"}`.

The API creates only fixed-format Opexnal OTP messages. The Android app validates the destination and message format before calling SmsManager. OTPs expire after five minutes, are HMAC-hashed for verification, AES-GCM encrypted in the queue, and limited to three verification attempts. Pairing credentials are stored as SHA-256 hashes and can be revoked by setting `revoked_at` in `sms_bridge_devices`.

## Important limitations

- This APK currently polls while its Activity is running; it is not yet a persistent Android foreground service. Do not force-stop the app or expect reliable background delivery after Android suspends/kills it.
- A successful Android SmsManager submission is not a carrier delivery receipt. The bridge acknowledgement records submission, not proof the recipient received the SMS.
- The recipient sees the Jio SIM's own sender number, not a branded Opexnal Sender ID. Jio/carrier anti-spam controls, charges, regional rules and terms apply.
- Test with numbers you own or have permission to verify. Never use the bridge for bulk, promotional, or arbitrary SMS.
- Google Play restricts SMS permissions. This debug/sideload APK does not bypass Play policy; a Play release requires a separate policy review.
- A real end-to-end test requires Render environment setup, running the migration, installing the APK on the SIM phone, pairing it, granting permission, and sending a test OTP. CI cannot verify the physical SIM or carrier delivery.
