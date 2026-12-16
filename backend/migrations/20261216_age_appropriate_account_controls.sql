-- Store only an age band, not a full date of birth.
-- Existing accounts remain "unknown" until an approved age-check flow exists.
ALTER TABLE users
  ADD COLUMN IF NOT EXISTS age_band VARCHAR(12) NOT NULL DEFAULT 'unknown';

ALTER TABLE users DROP CONSTRAINT IF EXISTS users_age_band_check;
ALTER TABLE users
  ADD CONSTRAINT users_age_band_check
  CHECK (age_band IN ('unknown', 'teen', 'adult'));

-- Unknown-age accounts receive privacy-first defaults until age verification is available.
UPDATE users
SET is_private = TRUE,
    allow_mentions_from = 'followers',
    allow_tags_from = 'followers'
WHERE age_band = 'unknown';
