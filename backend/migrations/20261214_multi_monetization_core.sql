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

-- Independent earning channels: eligibility and enrollment are separate from money movement.
CREATE TABLE IF NOT EXISTS creator_monetization_programs (
  code VARCHAR(40) PRIMARY KEY,
  display_name VARCHAR(100) NOT NULL,
  category VARCHAR(32) NOT NULL CHECK (category IN ('platform_rewards','fan_support','recurring','advertising','brand_partnership','affiliate','commerce','licensing')),
  description VARCHAR(500) NOT NULL,
  minimum_age SMALLINT NOT NULL DEFAULT 18 CHECK (minimum_age >= 13),
  requires_provider BOOLEAN NOT NULL DEFAULT TRUE,
  enabled BOOLEAN NOT NULL DEFAULT FALSE,
  supported_countries TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  requirements JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
INSERT INTO creator_monetization_programs (code,display_name,category,description,minimum_age,requires_provider,enabled,requirements) VALUES
('reels_rewards','Reels / Video Rewards','platform_rewards','Performance-based creator rewards where an approved program and provider are available.',18,TRUE,FALSE,'{"providerApproval":true}'::jsonb),
('gifts','Gifts','fan_support','Audience virtual gifts recorded after verified provider settlement.',18,TRUE,FALSE,'{"providerApproval":true}'::jsonb),
('live_support','Live Support','fan_support','Viewer support during eligible live broadcasts.',18,TRUE,FALSE,'{"providerApproval":true}'::jsonb),
('subscriptions','Subscriptions','recurring','Recurring paid access to creator benefits and exclusive content.',18,TRUE,FALSE,'{"providerApproval":true}'::jsonb),
('paid_content','Paid Content','commerce','Paid access to eligible exclusive posts, media, and collections.',18,TRUE,FALSE,'{"providerApproval":true}'::jsonb),
('ads_revenue_share','Ads Revenue Share','advertising','Revenue share from eligible ad placements and verified network reports.',18,TRUE,FALSE,'{"adNetworkApproval":true}'::jsonb),
('creator_marketplace','Creator Marketplace','brand_partnership','Brand discovery and campaign matching for eligible creators.',18,FALSE,FALSE,'{"brandReview":true}'::jsonb),
('brand_partnerships','Brand Partnerships','brand_partnership','Paid sponsored posts, reels, stories, and campaigns.',18,FALSE,FALSE,'{"contractRequired":true,"disclosureRequired":true}'::jsonb),
('affiliate','Affiliate','affiliate','Commission attribution for approved affiliate referrals and verified conversions.',18,TRUE,FALSE,'{"affiliateNetworkApproval":true}'::jsonb),
('tips','Tips','fan_support','Voluntary audience support recorded after verified payment settlement.',18,TRUE,FALSE,'{"providerApproval":true}'::jsonb),
('content_licensing','Content Licensing','licensing','Licensed use of creator-owned content with documented rights and contracts.',18,FALSE,FALSE,'{"rightsVerification":true}'::jsonb),
('digital_products','Digital Products & Courses','commerce','Creator-owned digital products and educational content sales.',18,TRUE,FALSE,'{"providerApproval":true}'::jsonb),
('paid_events','Paid Events & Workshops','commerce','Ticketed online events and workshops with attendance records.',18,TRUE,FALSE,'{"providerApproval":true}'::jsonb)
ON CONFLICT (code) DO UPDATE SET
 display_name=EXCLUDED.display_name,category=EXCLUDED.category,description=EXCLUDED.description,
 minimum_age=EXCLUDED.minimum_age,requires_provider=EXCLUDED.requires_provider,
 requirements=EXCLUDED.requirements,updated_at=NOW();

CREATE TABLE IF NOT EXISTS creator_program_enrollments (
  id UUID PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  program_code VARCHAR(40) NOT NULL REFERENCES creator_monetization_programs(code) ON DELETE RESTRICT,
  status VARCHAR(20) NOT NULL DEFAULT 'not_eligible'
    CHECK (status IN ('not_eligible','eligible','pending_review','approved','paused','rejected','closed')),
  eligibility_snapshot JSONB NOT NULL DEFAULT '{}'::jsonb,
  reviewed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id,program_code)
);
CREATE INDEX IF NOT EXISTS creator_program_enrollments_user_idx
 ON creator_program_enrollments (user_id,status,program_code);

CREATE TABLE IF NOT EXISTS creator_brand_campaigns (
  id UUID PRIMARY KEY,
  brand_account_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  creator_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  campaign_name VARCHAR(160) NOT NULL,
  deliverables JSONB NOT NULL DEFAULT '[]'::jsonb,
  contract_reference VARCHAR(200),
  status VARCHAR(20) NOT NULL DEFAULT 'offered'
    CHECK (status IN ('offered','accepted','in_progress','submitted','approved','completed','cancelled','disputed')),
  compensation_minor BIGINT CHECK (compensation_minor IS NULL OR compensation_minor > 0),
  currency CHAR(3) CHECK (currency IS NULL OR currency ~ '^[A-Z]{3}$'),
  disclosure_confirmed BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (brand_account_id <> creator_id)
);
CREATE INDEX IF NOT EXISTS creator_brand_campaigns_creator_idx
 ON creator_brand_campaigns (creator_id,status,created_at DESC);

CREATE TABLE IF NOT EXISTS creator_affiliate_events (
  id UUID PRIMARY KEY,
  creator_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  program_code VARCHAR(40) NOT NULL DEFAULT 'affiliate' REFERENCES creator_monetization_programs(code),
  content_id UUID,
  provider VARCHAR(40) NOT NULL,
  provider_event_id VARCHAR(200) NOT NULL,
  event_type VARCHAR(20) NOT NULL CHECK (event_type IN ('click','conversion','reversal')),
  commission_minor BIGINT CHECK (commission_minor IS NULL OR commission_minor >= 0),
  currency CHAR(3) CHECK (currency IS NULL OR currency ~ '^[A-Z]{3}$'),
  verified BOOLEAN NOT NULL DEFAULT FALSE,
  occurred_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (provider,provider_event_id)
);
CREATE INDEX IF NOT EXISTS creator_affiliate_events_creator_idx
 ON creator_affiliate_events (creator_id,occurred_at DESC);

CREATE TABLE IF NOT EXISTS creator_content_earning_events (
  id UUID PRIMARY KEY,
  creator_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  content_id UUID,
  program_code VARCHAR(40) NOT NULL REFERENCES creator_monetization_programs(code),
  provider VARCHAR(40) NOT NULL,
  provider_event_id VARCHAR(200) NOT NULL,
  qualified_units BIGINT NOT NULL DEFAULT 0 CHECK (qualified_units >= 0),
  gross_minor BIGINT NOT NULL DEFAULT 0 CHECK (gross_minor >= 0),
  currency CHAR(3) NOT NULL CHECK (currency ~ '^[A-Z]{3}$'),
  status VARCHAR(16) NOT NULL DEFAULT 'reported' CHECK (status IN ('reported','verified','reversed')),
  occurred_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (provider,provider_event_id)
);
CREATE INDEX IF NOT EXISTS creator_content_earning_events_creator_idx
 ON creator_content_earning_events (creator_id,program_code,occurred_at DESC);
