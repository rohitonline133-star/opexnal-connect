-- Transactional event outbox and idempotent consumer inbox.
CREATE TABLE IF NOT EXISTS opexnal_event_outbox (
  id UUID PRIMARY KEY,
  event_type VARCHAR(160) NOT NULL,
  occurred_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  version INTEGER NOT NULL DEFAULT 1 CHECK (version > 0),
  payload JSONB NOT NULL CHECK (jsonb_typeof(payload) = 'object'),
  attempts INTEGER NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  available_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  locked_at TIMESTAMPTZ,
  lock_token UUID,
  delivered_at TIMESTAMPTZ,
  dead_lettered_at TIMESTAMPTZ,
  last_error VARCHAR(500),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS opexnal_event_outbox_ready_idx
  ON opexnal_event_outbox (available_at, created_at)
  WHERE delivered_at IS NULL;

CREATE TABLE IF NOT EXISTS opexnal_event_inbox (
  consumer_name VARCHAR(120) NOT NULL,
  event_id UUID NOT NULL,
  event_type VARCHAR(160) NOT NULL,
  version INTEGER NOT NULL CHECK (version > 0),
  payload JSONB NOT NULL CHECK (jsonb_typeof(payload) = 'object'),
  received_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  processed_at TIMESTAMPTZ,
  PRIMARY KEY (consumer_name, event_id)
);
