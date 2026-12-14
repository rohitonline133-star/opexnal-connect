-- Multi-monetization accounting core. All amounts are integer minor units (e.g. paise).
CREATE TABLE IF NOT EXISTS monetization_accounts (
  id UUID PRIMARY KEY,
  owner_user_id UUID REFERENCES users(id) ON DELETE RESTRICT,
  account_type VARCHAR(24) NOT NULL CHECK (account_type IN ('creator','platform','advertiser','clearing')),
  currency CHAR(3) NOT NULL CHECK (currency ~ '^[A-Z]{3}$'),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (owner_user_id, account_type, currency)
);
CREATE TABLE IF NOT EXISTS monetization_transactions (
  id UUID PRIMARY KEY,
  idempotency_key VARCHAR(160) NOT NULL UNIQUE,
  source VARCHAR(32) NOT NULL CHECK (source IN ('subscription','gift','tip','paid_content','advertising','affiliate','refund','adjustment','payout')),
  external_event_id VARCHAR(200),
  status VARCHAR(16) NOT NULL DEFAULT 'posted' CHECK (status IN ('posted','reversed')),
  description VARCHAR(240) NOT NULL,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_by UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (source, external_event_id)
);
CREATE TABLE IF NOT EXISTS monetization_entries (
  id UUID PRIMARY KEY,
  transaction_id UUID NOT NULL REFERENCES monetization_transactions(id) ON DELETE RESTRICT,
  account_id UUID NOT NULL REFERENCES monetization_accounts(id) ON DELETE RESTRICT,
  direction VARCHAR(6) NOT NULL CHECK (direction IN ('debit','credit')),
  amount_minor BIGINT NOT NULL CHECK (amount_minor > 0),
  currency CHAR(3) NOT NULL CHECK (currency ~ '^[A-Z]{3}$'),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS monetization_entries_account_idx
  ON monetization_entries (account_id, created_at DESC);
CREATE INDEX IF NOT EXISTS monetization_transactions_source_idx
  ON monetization_transactions (source, created_at DESC);
CREATE TABLE IF NOT EXISTS creator_subscriptions (
  id UUID PRIMARY KEY,
  creator_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  subscriber_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  provider VARCHAR(24) NOT NULL,
  provider_subscription_id VARCHAR(200),
  status VARCHAR(16) NOT NULL CHECK (status IN ('pending','active','past_due','cancelled','expired')),
  currency CHAR(3) NOT NULL CHECK (currency ~ '^[A-Z]{3}$'),
  price_minor BIGINT NOT NULL CHECK (price_minor > 0),
  current_period_end TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (creator_id <> subscriber_id),
  UNIQUE (provider, provider_subscription_id)
);
CREATE INDEX IF NOT EXISTS creator_subscriptions_creator_idx
  ON creator_subscriptions (creator_id, status, created_at DESC);
CREATE TABLE IF NOT EXISTS monetization_payout_requests (
  id UUID PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  amount_minor BIGINT NOT NULL CHECK (amount_minor > 0),
  currency CHAR(3) NOT NULL CHECK (currency ~ '^[A-Z]{3}$'),
  status VARCHAR(16) NOT NULL DEFAULT 'requested'
    CHECK (status IN ('requested','under_review','approved','rejected','processing','paid','failed','cancelled')),
  provider VARCHAR(24),
  provider_payout_id VARCHAR(200),
  reviewed_by UUID REFERENCES users(id) ON DELETE SET NULL,
  reviewed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS monetization_payout_queue_idx
  ON monetization_payout_requests (status, created_at ASC);

-- Ledger postings are append-only; corrections must be represented by compensating transactions.
CREATE OR REPLACE FUNCTION reject_monetization_entry_mutation()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'Monetization ledger entries are immutable; post a compensating transaction.';
END;
$$;
DROP TRIGGER IF EXISTS monetization_entries_immutable ON monetization_entries;
CREATE TRIGGER monetization_entries_immutable
  BEFORE UPDATE OR DELETE ON monetization_entries
  FOR EACH ROW EXECUTE FUNCTION reject_monetization_entry_mutation();
