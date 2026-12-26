from app.agent_planner import create_safe_plan


def test_planner_selects_relevant_specialists():
    plan = create_safe_plan("Build a website and analyze a video")
    assert "software_engineering" in plan.agents
    assert "multimodal_analysis" in plan.agents
    assert plan.requires_user_approval is True


def test_planner_deduplicates_agents_and_limits_scope():
    plan = create_safe_plan("Translate this Hindi text and find a job")
    assert len(plan.agents) <= 4
    assert len(plan.agents) == len(set(plan.agents))


def test_planner_rejects_empty_objective():
    try:
        create_safe_plan("   ")
    except ValueError as exc:
        assert "cannot be empty" in str(exc)
    else:
        raise AssertionError("Expected empty objectives to be rejected")
