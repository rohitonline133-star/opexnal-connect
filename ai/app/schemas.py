from typing import Literal

from pydantic import BaseModel, ConfigDict


class HealthResponse(BaseModel):
    model_config = ConfigDict(extra="forbid")

    status: Literal["ok"]
    service: str


class Capability(BaseModel):
    model_config = ConfigDict(extra="forbid")

    name: str
    status: Literal["ready", "not_configured", "planned"]


class CapabilityResponse(BaseModel):
    model_config = ConfigDict(extra="forbid")

    service: str
    stage: str
    capabilities: list[Capability]
    note: str
