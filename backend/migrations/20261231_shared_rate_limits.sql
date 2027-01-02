-- Shared PostgreSQL-backed rate limits for all API instances.
-- Scope keys are HMACed by the application; raw IP/email/username values are never stored.
CREATE TABLE IF NOT EXISTS auth_rate_limits (
  key_hash CHAR(64) PRIMARY KEY CHECK (key_hash ~ '^[0-9a-f]{64}$'),
  hit_count INTEGER NOT NULL CHECK (hit_count > 0),
  reset_at TIMESTAMPTZ NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS auth_rate_limits_reset_at_idx ON auth_rate_limits (reset_at);
