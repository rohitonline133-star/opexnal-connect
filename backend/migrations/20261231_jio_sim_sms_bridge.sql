-- OTP-only Android SIM bridge. No arbitrary SMS body or destination is accepted.
ALTER TABLE users ADD COLUMN IF NOT EXISTS phone_e164 VARCHAR(16);
ALTER TABLE users ADD COLUMN IF NOT EXISTS phone_verified BOOLEAN NOT NULL DEFAULT FALSE;
CREATE UNIQUE INDEX IF NOT EXISTS users_phone_e164_unique_idx ON users (phone_e164) WHERE phone_e164 IS NOT NULL;
CREATE TABLE IF NOT EXISTS phone_signup_otps (
  id UUID PRIMARY KEY,
  phone_e164 VARCHAR(16) NOT NULL,
  otp_hash CHAR(64) NOT NULL,
  attempts SMALLINT NOT NULL DEFAULT 0 CHECK (attempts BETWEEN 0 AND 3),
  expires_at TIMESTAMPTZ NOT NULL,
  used_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS phone_signup_otps_phone_created_idx
  ON phone_signup_otps (phone_e164, created_at DESC);
CREATE TABLE IF NOT EXISTS sms_bridge_devices (
  id UUID PRIMARY KEY,
  device_name VARCHAR(80) NOT NULL,
  token_hash CHAR(64) NOT NULL UNIQUE,
  revoked_at TIMESTAMPTZ,
  last_seen_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS sms_bridge_jobs (
  id UUID PRIMARY KEY,
  otp_id UUID NOT NULL UNIQUE REFERENCES phone_signup_otps(id) ON DELETE CASCADE,
  device_id UUID REFERENCES sms_bridge_devices(id) ON DELETE SET NULL,
  phone_e164 VARCHAR(16) NOT NULL,
  otp_ciphertext TEXT NOT NULL,
  otp_iv CHAR(24) NOT NULL,
  otp_tag CHAR(32) NOT NULL,
  status VARCHAR(12) NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending','leased','sent','failed','expired')),
  lease_until TIMESTAMPTZ,
  attempts SMALLINT NOT NULL DEFAULT 0 CHECK (attempts BETWEEN 0 AND 3),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  sent_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS sms_bridge_jobs_claim_idx
  ON sms_bridge_jobs (created_at)
  WHERE status IN ('pending','leased');
