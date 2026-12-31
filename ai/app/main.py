from pathlib import Path

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.media_intake import router as media_router
from app.routes import router
from app.schemas import Capability, CapabilityResponse, HealthResponse
from app.settings import get_settings

app = FastAPI(
    title="Opex AI Service",
    version="0.2.0",
    description="LLM gateway and bounded agent foundation for Opex AI.",
)

# Configure exact frontend origins before enabling browser access.
app.add_middleware(
    CORSMiddleware,
    allow_origins=get_settings().cors_origins,
    allow_credentials=False,
    allow_methods=["GET", "POST"],
    allow_headers=["Authorization", "Content-Type"],
)

app.include_router(router)
app.include_router(media_router)


@app.get("/health", response_model=HealthResponse, tags=["operations"])
async def health() -> HealthResponse:
    return HealthResponse(status="ok", service="opex-ai")


@app.get("/v1/capabilities", response_model=CapabilityResponse, tags=["discovery"])
async def capabilities() -> CapabilityResponse:
    settings = get_settings()
    local_model_present = bool(
        settings.local_model_path
        and Path(settings.local_model_path).expanduser().is_dir()
    )
    remote_provider_configured = bool(
        settings.model_base_url and settings.model_name and settings.model_api_key
    )
    model_configured = local_model_present or remote_provider_configured

    return CapabilityResponse(
        service="opex-ai",
        stage="llm-gateway-and-planner",
        capabilities=[
            Capability(name="text_llm_gateway", status="ready" if model_configured else "not_configured"),
            Capability(name="bounded_task_planner", status="ready"),
            Capability(name="agent_orchestration", status="planned"),
            Capability(name="web_research", status="planned"),
            Capability(name="image_analysis", status="planned"),
            Capability(name="audio_analysis", status="planned"),
            Capability(name="video_analysis", status="planned"),
            Capability(name="document_analysis", status="planned"),
            Capability(name="media_intake_validation", status="ready"),
            Capability(name="tool_execution", status="planned"),
            Capability(name="multilingual", status="planned"),
        ],
        note=(
            "The text gateway reports ready only when a local model directory exists "
            "or all optional remote-provider settings are present; this is configuration "
            "status, not a successful inference health check. The planner creates proposals "
            "only; it does not execute external actions. Media intake validates size and "
            "file signatures; optional ClamAV scanning is fail-closed when required, but AI media analysis is not enabled."
        ),
    )
