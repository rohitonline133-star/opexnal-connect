-- Enforce case-insensitive username uniqueness for existing and new accounts.
-- The preflight intentionally stops the migration if legacy case-only duplicates exist;
-- resolve those accounts before applying the unique index.
DO $$
BEGIN
  IF EXISTS (
    SELECT lower(username)
    FROM users
    GROUP BY lower(username)
    HAVING COUNT(*) > 1
  ) THEN
    RAISE EXCEPTION
      'Cannot enforce case-insensitive usernames: duplicate usernames differ only by case. Resolve duplicates, then rerun this migration.';
  END IF;
END
$$;

CREATE UNIQUE INDEX IF NOT EXISTS users_username_lower_unique_idx
  ON users (lower(username));
