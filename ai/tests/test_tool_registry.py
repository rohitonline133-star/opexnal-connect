import pytest

from app.tool_registry import ToolDefinition, ToolRegistry


async def dummy_handler(arguments: dict) -> dict:
    return {"ok": True}


def test_registry_only_exposes_registered_tools():
    registry = ToolRegistry()
    registry.register(
        ToolDefinition(
            name="safe_lookup",
            description="A controlled lookup tool",
            requires_approval=False,
            handler=dummy_handler,
        )
    )
    assert registry.describe() == [
        {
            "name": "safe_lookup",
            "description": "A controlled lookup tool",
            "requires_approval": False,
        }
    ]


def test_registry_rejects_unknown_tool_names():
    registry = ToolRegistry()
    with pytest.raises(LookupError):
        registry.get("run_arbitrary_shell")
