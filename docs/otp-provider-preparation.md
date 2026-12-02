# Opexnal OTP provider preparation (no Firebase)

## Current implementation
- Signup email OTP is already generated and verified by the Opexnal Node backend.
- Email delivery currently requires a configured SMTP provider or Resend sender.
- Signup currently has no phone-number field or phone verification route.
- This branch adds only the additive phone database foundation. It does not enable sending until a provider account is configured and backend/client integration is completed.

## Provider direction
- Keep the existing Render API and PostgreSQL database.
- Keep email OTP on the existing backend mail adapter. For public delivery, the email provider may require a verified sender/domain; a free tier is not a promise of unrestricted public sending.
- For India mobile OTP, MSG91 is a possible provider. Its OTP API requires an account auth key and OTP template ID; its documentation says Indian SMS setup may require sender-ID/DLT configuration. A provider's free widget/plan is quota-limited and may have restrictions.
- Never put provider credentials in browser code, GitHub, chat, or logs. Store them only as private Render environment variables.

## Planned Render variables (names only; do not commit values)
- MSG91_AUTHKEY
- MSG91_OTP_TEMPLATE_ID
- MSG91_WIDGET_ID (only if using the MSG91 OTP Widget)
- MSG91_WIDGET_TOKEN (only if using widget token authentication)
- Existing email variables: RESEND_API_KEY + RESEND_FROM, or SMTP_HOST / SMTP_PORT / SMTP_USER / SMTP_PASS / SMTP_FROM
- Existing OPEXNAL_OTP_PEPPER (or OTP_PEPPER) must remain a random secret of at least 32 characters.

## Required implementation sequence
1. Choose MSG91's server-side SendOTP + VerifyOTP API or its OTP Widget. Do not mix the two verification models.
2. Configure the provider's OTP template/widget and complete any required India sender/DLT checks in the provider dashboard.
3. Add signup phone input in E.164 format (+91XXXXXXXXXX for India), server validation, rate-limited send/resend/verify endpoints, and phone_verified update.
4. Require both email_verified and phone_verified before the account is considered fully verified.
5. Test with an explicitly authorized test number and email; confirm provider response, expiry, wrong-code limit, resend cooldown, duplicate phone rejection, and database state.
6. Deploy only after tests pass.

## Important
- No domain is required for the mobile-number SMS channel itself.
- A public email sender may require domain verification. Do not claim public email delivery works until a real external inbox receives the message.
- Free quotas, trial eligibility, and SMS costs can change. There is no guarantee of unlimited free OTP delivery.
- Do not paste API keys, auth keys, passwords, or database connection strings into chat.
