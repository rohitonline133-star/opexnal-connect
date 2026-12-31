# Opexnal SMS Bridge (Android)

OTP-only Android companion for a phone with an active Jio SIM. It cannot send arbitrary SMS text or user-selected destinations.

## Render backend configuration

Set these server-only variables on the Opexnal API service:
- `DATABASE_URL`: PostgreSQL connection string.
- `JWT_SECRET` (or `OPEXNAL_JWT_SECRET`): existing API signing secret, 32+ random characters.
- `OPEXNAL_OTP_PEPPER` (or existing `OTP_PEPPER`): 32+ random characters. Keep it stable; it derives OTP HMAC hashes and the AES-256-GCM queue encryption key.
- `OPEXNAL_SMS_BRIDGE_ENROLLMENT_SECRET`: a separate random secret of at least 32 characters. Never put it in the web app or repository.

Deploy the API branch and run `npm run backend:migrate`. The startup runner includes `20261231_jio_sim_sms_bridge`. Ensure the backend process uses the repository's normal `npm run backend:start` command.

## Pair and operate

1. Download the GitHub Actions artifact named `opexnal-sms-bridge-debug` after the Android APK workflow succeeds.
2. Install the debug APK on the Android phone containing the Jio SIM.
3. Open the app, enter the Render API HTTPS origin, a device name, and the enrollment secret; tap **Pair this phone**. The returned device token is stored using AndroidX encrypted shared preferences backed by Android Keystore. Pairing a replacement device revokes the previous bridge device.
4. Tap **Grant SMS permission** and allow Android's SEND_SMS permission.
5. Tap **Start OTP service**. Allow notification permission when prompted; tap Start again. A persistent foreground notification indicates that the OTP bridge is active.
6. In Opexnal signup, enter the email and the phone number that should receive the OTP. The API queues an SMS only for that submitted number and sends the separate email OTP.
7. Verify the email code, then the SMS code. Both are required before login for accounts with a phone number.
8. Tap **Stop service** when you no longer want the phone to poll for OTPs.

The Android service polls the authenticated queue over HTTPS every eight seconds. It validates the E.164 destination and the fixed Opexnal OTP message format before calling Android SmsManager. The server hashes OTPs with HMAC, encrypts queued OTP values with AES-256-GCM, expires them after five minutes, and allows at most three verification attempts. Resend is throttled. The pairing token is stored as a hash on the server and encrypted on the phone.

## API routes

- `POST /api/v1/sms-bridge/pair` — one-time enrollment-secret pairing.
- `POST /api/v1/sms-bridge/jobs/claim` — authenticated device claims one eligible unexpired OTP job.
- `POST /api/v1/sms-bridge/jobs/:jobId/ack` — device acknowledges SMS submission/failure.
- `POST /api/v1/auth/phone-otp/resend` — rate-limited resend for an unverified signup phone number.
- `POST /api/v1/auth/phone-otp/verify` — verifies the code and marks the matching signup phone as verified.

## Important operating limits

- The foreground service improves reliability while the app is active, but Android may stop it due to battery management, force-stop, reboot, network loss, or vendor restrictions. Android 15 also limits data-sync foreground-service runtime. This is **not guaranteed 24/7 delivery**; open the app and restart the service after a reboot or interruption.
- The server's acknowledgement means Android accepted the SMS submission call; it is not a carrier delivery receipt or proof the recipient received the SMS.
- The recipient sees the SIM's own sender number, not an Opexnal branded Sender ID. Jio/carrier fees, anti-spam limits, service terms, and regional rules apply.
- Use only for account verification requested by the person entering the number. Never use for bulk, promotional, or arbitrary messaging.
- Google Play restricts SMS permissions. This sideload/debug APK does not bypass Play policy; a Play Store release requires policy review and may not be approved.
- Real end-to-end validation still requires the Render environment variables and database migration, installing/pairing the APK, granting permissions, and testing a Jio SIM with a phone number you control. CI cannot test physical carrier delivery.
