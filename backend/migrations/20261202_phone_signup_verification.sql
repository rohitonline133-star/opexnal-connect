-- Additive phone verification foundation for the existing custom Opexnal auth system.
-- This migration does not send SMS; provider credentials and DLT/template setup are separate.
ALTER TABLE users
  ADD COLUMN IF NOT EXISTS phone_e164 VARCHAR(16),
  ADD COLUMN IF NOT EXISTS phone_verified BOOLEAN NOT NULL DEFAULT FALSE;

CREATE UNIQUE INDEX IF NOT EXISTS users_phone_e164_unique
  ON users (phone_e164)
  WHERE phone_e164 IS NOT NULL;

CREATE TABLE IF NOT EXISTS phone_signup_verifications (
  id UUID PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  provider VARCHAR(32) NOT NULL,
  provider_request_id VARCHAR(128),
  phone_e164 VARCHAR(16) NOT NULL,
  attempts SMALLINT NOT NULL DEFAULT 0 CHECK (attempts BETWEEN 0 AND 5),
  expires_at TIMESTAMPTZ NOT NULL,
  verified_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS phone_signup_verifications_user_created_idx
  ON phone_signup_verifications (user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS phone_signup_verifications_expiry_idx
  ON phone_signup_verifications (expires_at)
  WHERE verified_at IS NULL;
