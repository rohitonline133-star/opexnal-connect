-- Preserve old AI-plan history without leaving unsupported tasks in the active allowlist.
UPDATE opexnal_builder_tasks
SET task_type = 'legacy.ai.plan'
WHERE task_type = 'ai.plan';

ALTER TABLE opexnal_builder_tasks
  DROP CONSTRAINT IF EXISTS opexnal_builder_tasks_task_type_check;

ALTER TABLE opexnal_builder_tasks
  ADD CONSTRAINT opexnal_builder_tasks_task_type_check
  CHECK (task_type IN ('db.health', 'queue.stats', 'legacy.ai.plan'));
