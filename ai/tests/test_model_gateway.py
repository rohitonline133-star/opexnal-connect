import asyncio
from types import SimpleNamespace

import pytest

from app import model_gateway


def test_local_model_is_preferred_without_remote_credentials(monkeypatch):
    settings = SimpleNamespace(
        local_model_path="/models/opex-base",
        local_max_new_tokens=128,
        model_base_url=None,
        model_name=None,
        model_api_key=None,
    )
    monkeypatch.setattr(model_gateway, "get_settings", lambda: settings)
    monkeypatch.setattr(
        model_gateway,
        "_generate_local",
        lambda path, prompt, limit: f"{path}:{prompt}:{limit}",
    )

    result = asyncio.run(model_gateway.generate_text("नमस्ते"))
    assert result == "/models/opex-base:नमस्ते:128"


def test_remote_provider_is_not_required(monkeypatch):
    settings = SimpleNamespace(
        local_model_path=None,
        model_base_url=None,
        model_name=None,
        model_api_key=None,
    )
    monkeypatch.setattr(model_gateway, "get_settings", lambda: settings)

    with pytest.raises(model_gateway.ModelNotConfiguredError):
        asyncio.run(model_gateway.generate_text("Hello"))
