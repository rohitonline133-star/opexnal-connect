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
    allow_origins=[],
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
    model_ready = bool(settings.local_model_path or (settings.model_base_url and settings.model_name and settings.model_api_key))
    return CapabilityResponse(
        service="opex-ai",
        stage="llm-gateway-and-planner",
        capabilities=[
            Capability(name="text_llm_gateway", status="ready" if model_ready else "not_configured"),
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
            "The gateway prefers a pre-provisioned local model; remote provider configuration is optional. "
            "The planner creates proposals only; it does not execute external actions."
        ),
    )
