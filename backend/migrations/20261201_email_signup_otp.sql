-- Signup email OTPs are stored only as keyed HMAC hashes. Never store or log the plaintext code.
CREATE TABLE IF NOT EXISTS email_signup_otps (
  id UUID PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  otp_hash CHAR(64) NOT NULL,
  attempts SMALLINT NOT NULL DEFAULT 0 CHECK (attempts BETWEEN 0 AND 3),
  expires_at TIMESTAMPTZ NOT NULL,
  used_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS email_signup_otps_user_created_idx
  ON email_signup_otps (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS email_signup_otps_expiry_idx
  ON email_signup_otps (expires_at)
  WHERE used_at IS NULL;
