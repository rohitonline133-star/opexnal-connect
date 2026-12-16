-- Shared API rate limits across all API instances.
-- Keys are SHA-256 digests; raw IPs, emails and account identifiers are not stored.
CREATE TABLE IF NOT EXISTS api_rate_limits (
  bucket_key CHAR(64) PRIMARY KEY,
  window_started_at TIMESTAMPTZ NOT NULL,
  hit_count INTEGER NOT NULL CHECK (hit_count > 0),
  expires_at TIMESTAMPTZ NOT NULL
);
CREATE INDEX IF NOT EXISTS api_rate_limits_expiry_idx
  ON api_rate_limits (expires_at);
