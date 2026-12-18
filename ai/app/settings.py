from functools import lru_cache

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_prefix="OPEX_AI_", extra="ignore")

    local_model_path: str | None = None
    local_max_new_tokens: int = Field(default=512, ge=1, le=8192)
    model_provider: str | None = None
    model_base_url: str | None = None
    model_name: str | None = None
    model_api_key: str | None = None
    cors_origins: list[str] = Field(default_factory=list)
    database_url: str | None = Field(default=None, validation_alias="DATABASE_URL")
    model_timeout_seconds: float = Field(default=45.0, gt=0, le=600)
    max_prompt_chars: int = Field(default=12_000, ge=1, le=1_000_000)
    max_upload_mb: int = Field(default=100, ge=1, le=2048)
    malware_scan_required: bool = False
    malware_scanner_executable: str = "clamscan"
    malware_scan_timeout_seconds: float = Field(default=30.0, gt=0, le=600)


@lru_cache
def get_settings() -> Settings:
    return Settings()
