CREATE TABLE IF NOT EXISTS opexnal_builder_tasks (
  id UUID PRIMARY KEY,
  created_by UUID REFERENCES users(id) ON DELETE SET NULL,
  task_type VARCHAR(40) NOT NULL CHECK (task_type IN ('ai.plan')),
  status VARCHAR(20) NOT NULL DEFAULT 'queued'
    CHECK (status IN ('queued','running','succeeded','failed','blocked','cancelled')),
  instruction TEXT NOT NULL CHECK (char_length(instruction) BETWEEN 1 AND 5000),
  result JSONB,
  attempts INTEGER NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  max_attempts INTEGER NOT NULL DEFAULT 5 CHECK (max_attempts BETWEEN 1 AND 10),
  available_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  locked_at TIMESTAMPTZ,
  lock_token UUID,
  worker_id VARCHAR(120),
  started_at TIMESTAMPTZ,
  finished_at TIMESTAMPTZ,
  last_error VARCHAR(1000),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS opexnal_builder_tasks_ready_idx
  ON opexnal_builder_tasks (available_at, created_at) WHERE status = 'queued';
CREATE INDEX IF NOT EXISTS opexnal_builder_tasks_owner_idx
  ON opexnal_builder_tasks (created_by, created_at DESC);


CREATE TABLE IF NOT EXISTS opexnal_builder_task_events (
  id BIGSERIAL PRIMARY KEY,
  task_id UUID NOT NULL REFERENCES opexnal_builder_tasks(id) ON DELETE CASCADE,
  from_status VARCHAR(20),
  to_status VARCHAR(20) NOT NULL,
  message VARCHAR(1000) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS opexnal_builder_task_events_task_idx
  ON opexnal_builder_task_events (task_id, created_at DESC);
