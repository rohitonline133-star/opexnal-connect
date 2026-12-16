-- Durable inbox message requests. Requests stay outside conversations until recipient approval.
CREATE TABLE IF NOT EXISTS message_requests (
  id UUID PRIMARY KEY,
  sender_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  recipient_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  initial_message VARCHAR(500) NOT NULL CHECK (length(trim(initial_message)) > 0),
  status VARCHAR(12) NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending','accepted','declined')),
  conversation_id UUID REFERENCES conversations(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (sender_id, recipient_id),
  CHECK (sender_id <> recipient_id)
);
CREATE INDEX IF NOT EXISTS message_requests_recipient_pending_idx
  ON message_requests (recipient_id, created_at DESC) WHERE status='pending';
CREATE INDEX IF NOT EXISTS message_requests_sender_idx
  ON message_requests (sender_id, created_at DESC);
