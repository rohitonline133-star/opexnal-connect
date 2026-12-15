-- Store only an age band, not a full date of birth.
-- Existing accounts remain "unknown" until an approved age-check flow exists.
ALTER TABLE users
  ADD COLUMN IF NOT EXISTS age_band VARCHAR(12) NOT NULL DEFAULT 'unknown';

ALTER TABLE users DROP CONSTRAINT IF EXISTS users_age_band_check;
ALTER TABLE users
  ADD CONSTRAINT users_age_band_check
  CHECK (age_band IN ('unknown', 'teen', 'adult'));
