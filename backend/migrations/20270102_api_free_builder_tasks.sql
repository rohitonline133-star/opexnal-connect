-- Preserve historical AI-plan records while stopping unsupported pending work.
UPDATE opexnal_builder_tasks
SET task_type = 'legacy.ai.plan',
    status = CASE WHEN status IN ('queued', 'running') THEN 'blocked' ELSE status END,
    last_error = CASE WHEN status IN ('queued', 'running')
      THEN 'AI planning was removed; this legacy task requires manual review.'
      ELSE last_error END,
    locked_at = NULL,
    lock_token = NULL,
    worker_id = NULL,
    finished_at = CASE WHEN status IN ('queued', 'running') THEN NOW() ELSE finished_at END
WHERE task_type = 'ai.plan';

ALTER TABLE opexnal_builder_tasks
  DROP CONSTRAINT IF EXISTS opexnal_builder_tasks_task_type_check;

ALTER TABLE opexnal_builder_tasks
  ADD CONSTRAINT opexnal_builder_tasks_task_type_check
  CHECK (task_type IN ('db.health', 'queue.stats', 'legacy.ai.plan'));
