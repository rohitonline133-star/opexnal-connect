-- New-device login verification. OTPs and device credentials are stored only as hashes.
CREATE TABLE IF NOT EXISTS auth_login_challenges (
  id UUID PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  challenge_token_hash CHAR(64) NOT NULL UNIQUE,
  otp_hash CHAR(64) NOT NULL,
  attempts SMALLINT NOT NULL DEFAULT 0 CHECK (attempts BETWEEN 0 AND 5),
  expires_at TIMESTAMPTZ NOT NULL,
  consumed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS auth_login_challenges_user_created_idx
  ON auth_login_challenges (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS auth_login_challenges_expiry_idx
  ON auth_login_challenges (expires_at) WHERE consumed_at IS NULL;

CREATE TABLE IF NOT EXISTS trusted_auth_devices (
  id UUID PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  device_token_hash CHAR(64) NOT NULL,
  device_label VARCHAR(160),
  expires_at TIMESTAMPTZ NOT NULL,
  revoked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, device_token_hash)
);
CREATE INDEX IF NOT EXISTS trusted_auth_devices_user_active_idx
  ON trusted_auth_devices (user_id, expires_at DESC)
  WHERE revoked_at IS NULL;
