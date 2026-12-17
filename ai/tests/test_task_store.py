from app.task_store import TaskStatus, create_task, get_task


def test_new_task_waits_for_approval():
    task = create_task("Prepare a research summary", {"steps": ["research"]})
    assert task.status == TaskStatus.AWAITING_APPROVAL
    assert get_task(task.task_id) == task


def test_unknown_task_returns_none():
    assert get_task("not-a-real-task") is None
