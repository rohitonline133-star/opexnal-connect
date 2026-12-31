# Opexnal SMS Bridge (Android)

This is the native Android companion-app scaffold for a phone-hosted Opexnal OTP delivery bridge.

## Current status

- Android Gradle project and launcher screen are scaffolded.
- No SMS permission is requested and no SMS is sent yet.
- Backend device pairing, one-time OTP job leasing/acknowledgement, replay protection, and Android delivery worker are not implemented.
- Do not install this as a production OTP sender yet.

## Required production design

1. Render backend creates OTP jobs only from signup/resend flows; never accept arbitrary message text.
2. Pairing uses a one-time, short-lived enrollment code and a device-specific revocable credential. Store only credential hashes server-side.
3. Companion app polls over HTTPS, receives a narrowly scoped OTP job, and acknowledges a single delivery attempt.
4. OTP jobs expire quickly, are bound to a verified destination and signup attempt, and are never returned to normal application clients.
5. Add server-side quotas, device heartbeat, audit events, replay protection, and revocation.
6. Android SMS delivery must use explicit user-granted permission and show clear device status. Google Play distribution requires policy review; sideloading does not bypass Android permission controls.

## Build

Open this directory in Android Studio with JDK 17 and Android SDK 35, then build the app debug variant. A distributable APK must be built and tested on the target phone before claiming SMS delivery works.
