from functools import lru_cache

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_prefix="OPEX_AI_", extra="ignore")

    local_model_path: str | None = None
    local_max_new_tokens: int = 512
    model_provider: str | None = None
    model_base_url: str | None = None
    model_name: str | None = None
    model_api_key: str | None = None
    database_url: str | None = Field(default=None, validation_alias="DATABASE_URL")
    model_timeout_seconds: float = 45.0
    max_prompt_chars: int = 12_000
    max_upload_mb: int = 100
    malware_scan_required: bool = False
    malware_scanner_executable: str = "clamscan"
    malware_scan_timeout_seconds: float = 30.0


@lru_cache
def get_settings() -> Settings:
    return Settings()
