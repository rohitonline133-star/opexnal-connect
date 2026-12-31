-- Store the date of birth supplied during signup. Existing accounts remain
-- unverified for age-based features until their DOB is collected and validated.
ALTER TABLE users
  ADD COLUMN IF NOT EXISTS date_of_birth DATE;

COMMENT ON COLUMN users.date_of_birth IS
  'Private signup date of birth; never expose through public profile APIs.';
