# Opexnal OTP provider preparation (no Firebase)

## Current implementation
- Signup email OTP is already generated and verified by the Opexnal Node backend.
- Email delivery currently requires a configured SMTP provider or Resend sender.
- This branch adds the phone-number field and phone verification route; live sending still depends on provider configuration.
- This branch adds an additive phone database foundation, a signup phone field, MSG91 SendOTP/VerifyOTP backend endpoints, and a two-step email-then-mobile verification screen. Live sending still requires an MSG91 account configuration.

## Provider direction
- Keep the existing Render API and PostgreSQL database.
- Keep email OTP on the existing backend mail adapter. For public delivery, the email provider may require a verified sender/domain; a free tier is not a promise of unrestricted public sending.
- For India mobile OTP, MSG91 is a possible provider. Its OTP API requires an account auth key and OTP template ID; its documentation says Indian SMS setup may require sender-ID/DLT configuration. A provider's free widget/plan is quota-limited and may have restrictions.
- Never put provider credentials in browser code, GitHub, chat, or logs. Store them only as private Render environment variables.

## Render variables (names only; never commit values)
- MSG91_AUTHKEY
- MSG91_OTP_TEMPLATE_ID
- MSG91_WIDGET_ID (only if using the MSG91 OTP Widget)
- MSG91_WIDGET_TOKEN (only if using widget token authentication)
- Existing email variables: RESEND_API_KEY + RESEND_FROM, or SMTP_HOST / SMTP_PORT / SMTP_USER / SMTP_PASS / SMTP_FROM
- Existing OPEXNAL_OTP_PEPPER (or OTP_PEPPER) must remain a random secret of at least 32 characters.

## Implemented in this branch
- Signup accepts a phone number in E.164 format and stores it in `users.phone_e164`.
- Email OTP remains on the existing backend and is verified first.
- After email verification, the signup page requests a mobile OTP through `/api/v1/auth/send-signup-phone-otp`.
- `/api/v1/auth/resend-signup-phone-otp` requests a rate-limited SMS resend through MSG91.
- `/api/v1/auth/verify-signup-phone-otp` verifies through MSG91's server-side Verify OTP endpoint and marks `users.phone_verified=true`.
- Login rejects a signup account whose phone number is present but not verified.
- MSG91 generates and verifies the OTP; Opexnal does not store the SMS code.

## Remaining before production
1. Configure the MSG91 OTP template with the `##OTP##` variable and complete required India sender/DLT checks in the provider dashboard.
2. Add the two MSG91 variables in Render's private environment settings.
3. Apply the phone migration to the Render PostgreSQL database.
4. Test using an explicitly authorized test number and email; confirm send/verify, expiry, wrong-code limit, resend cooldown, duplicate phone rejection, and database state.
5. Run repository checks and deploy only after they pass.

## Important
- No domain is required for the mobile-number SMS channel itself.
- A public email sender may require domain verification. Do not claim public email delivery works until a real external inbox receives the message.
- Free quotas, trial eligibility, and SMS costs can change. There is no guarantee of unlimited free OTP delivery.
- Do not paste API keys, auth keys, passwords, or database connection strings into chat.
