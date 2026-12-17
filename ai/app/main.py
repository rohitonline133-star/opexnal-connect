from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.schemas import Capability, CapabilityResponse, HealthResponse

app = FastAPI(
    title="Opex AI Service",
    version="0.1.0",
    description="Foundation API for Opex AI multimodal and agentic capabilities.",
)

# Restrict origins through deployment configuration before enabling browser clients.
# No wildcard CORS policy is enabled by default.
app.add_middleware(
    CORSMiddleware,
    allow_origins=[],
    allow_credentials=False,
    allow_methods=["GET", "POST"],
    allow_headers=["Authorization", "Content-Type"],
)


@app.get("/health", response_model=HealthResponse, tags=["operations"])
async def health() -> HealthResponse:
    return HealthResponse(status="ok", service="opex-ai")


@app.get("/v1/capabilities", response_model=CapabilityResponse, tags=["discovery"])
async def capabilities() -> CapabilityResponse:
    return CapabilityResponse(
        service="opex-ai",
        stage="foundation",
        capabilities=[
            Capability(name="text_llm", status="not_configured"),
            Capability(name="agent_orchestration", status="planned"),
            Capability(name="web_research", status="planned"),
            Capability(name="image_analysis", status="planned"),
            Capability(name="audio_analysis", status="planned"),
            Capability(name="video_analysis", status="planned"),
            Capability(name="document_analysis", status="planned"),
            Capability(name="tool_execution", status="planned"),
            Capability(name="multilingual", status="planned"),
        ],
        note="This foundation reports capability status honestly; no model or task execution is configured yet.",
    )
