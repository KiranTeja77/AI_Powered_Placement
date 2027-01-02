"""HTTP layer. Internal only: the Spring Boot API calls this service, browsers never do.

Privacy: resume text is never logged. Pydantic's default 422 body repeats the offending input, so
validation errors are rewritten to carry only the field and the rule that failed.
"""

import logging
import os
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.concurrency import run_in_threadpool
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse

from app.config import (
    CLASSIFIER_PATH,
    ENGINE_VERSION,
    GEMINI_MODEL,
    GEMINI_TIMEOUT_SECONDS,
    MAX_UPLOAD_BYTES,
    NER_PATH,
    classifier_enabled,
    llm_enabled,
    ner_enabled,
    semantic_model_needed,
    semantic_similarity_enabled,
)
from app.data import load_data
from app.extract import ExtractError, extract_resume
from app.llm.advisor import recommend_roles
from app.llm.provider import GeminiProvider
from app.llm.roadmap_notes import roadmap_notes
from app.llm.state import active_provider, set_active_provider
from app.pipeline.analyze import analyze, compare_skills
from app.pipeline.category import load_model, set_active_model
from app.pipeline.compare import UnknownRoleError
from app.pipeline.jd import match_job_description
from app.pipeline.ner import load_model as load_ner
from app.pipeline.ner import set_active_model as set_active_ner
from app.pipeline.revise import InvalidEditsError, revise
from app.pipeline.semantic import (
    active_index,
    add_jd_semantics,
    build_index,
    load_encoder,
    set_active_index,
)
from app.pipeline.skills import default_matcher
from app.schemas import (
    AnalyzeRequest,
    AnalyzeResponse,
    CompareRequest,
    CompareResponse,
    ExtractResponse,
    JdMatchRequest,
    JdMatchResponse,
    RecommendRolesRequest,
    RecommendRolesResponse,
    ReviseRequest,
    ReviseResponse,
    RoadmapNotesRequest,
    RoadmapNotesResponse,
)

log = logging.getLogger("ai-service")


@asynccontextmanager
async def lifespan(_: FastAPI) -> AsyncIterator[None]:
    taxonomy, catalogue = load_data()  # refuse to start with a broken taxonomy or role file
    default_matcher()  # build the matcher now rather than on the first request
    if semantic_model_needed():
        # Load the model and embed the taxonomy once, here, never per request. A missing model
        # stops the service from starting rather than quietly turning the layer off.
        set_active_index(build_index(load_encoder(), taxonomy, catalogue))
    if classifier_enabled():
        # Loaded once, here. A missing file stops the service from starting.
        set_active_model(load_model(CLASSIFIER_PATH))
    if ner_enabled():
        # Loaded once, here. A missing model stops the service from starting.
        set_active_ner(load_ner(NER_PATH, taxonomy))
    if llm_enabled():
        # The key comes only from the environment. Without one the advisor is simply unavailable.
        key = os.environ.get("GEMINI_API_KEY", "").strip()
        if key:
            set_active_provider(GeminiProvider(key, GEMINI_MODEL, GEMINI_TIMEOUT_SECONDS))
        else:
            log.warning("LLM_ENABLED is on but GEMINI_API_KEY is not set: career advice is off")
    yield
    set_active_provider(None)
    set_active_index(None)
    set_active_model(None)
    set_active_ner(None)


app = FastAPI(title="PlaceWise AI service", docs_url=None, redoc_url=None, lifespan=lifespan)


@app.exception_handler(RequestValidationError)
async def validation_error(_: Request, exc: RequestValidationError) -> JSONResponse:
    # Deliberately drops "input" and "ctx": they can contain the resume text.
    detail = [
        {"loc": list(e["loc"]), "msg": str(e["msg"]), "type": str(e["type"])} for e in exc.errors()
    ]
    return JSONResponse(status_code=422, content={"detail": detail})


@app.exception_handler(UnknownRoleError)
async def unknown_role(_: Request, exc: UnknownRoleError) -> JSONResponse:
    detail = [{"loc": ["body", "target_roles"], "msg": str(exc), "type": "unknown_role"}]
    return JSONResponse(status_code=422, content={"detail": detail})


@app.exception_handler(InvalidEditsError)
async def invalid_edits(_: Request, exc: InvalidEditsError) -> JSONResponse:
    # Skill ids only: they are taxonomy ids, never resume text.
    detail = [
        {
            "loc": ["body", field],
            "msg": f"Not valid for this analysis: {', '.join(ids)}",
            "type": "invalid_edit",
        }
        for field, ids in exc.errors.items()
    ]
    return JSONResponse(status_code=422, content={"detail": detail})


@app.exception_handler(ExtractError)
async def extract_error(_: Request, exc: ExtractError) -> JSONResponse:
    # A code and a fixed sentence, never anything read from the file.
    return JSONResponse(status_code=exc.status, content={"code": exc.code, "message": exc.message})


@app.exception_handler(Exception)
async def unexpected_error(_: Request, exc: Exception) -> JSONResponse:
    log.error("request failed: %s", type(exc).__name__)  # the type only, never the message
    return JSONResponse(status_code=500, content={"detail": "The analysis could not be completed."})


@app.get("/health")
def health() -> dict[str, str | bool]:
    # The engine version lets the API tell a student that an analysis came from an older analyzer;
    # llm_enabled lets it hide the career advice card when no model is available.
    return {
        "status": "ok",
        "engine_version": ENGINE_VERSION,
        "llm_enabled": active_provider() is not None,
    }


@app.post("/analyze")
def analyze_resume(request: AnalyzeRequest) -> AnalyzeResponse:
    return analyze(request.text, request.target_roles)


@app.post("/compare")
def compare(request: CompareRequest) -> CompareResponse:
    return compare_skills(request.skills, request.target_roles)


@app.post("/revise")
def revise_analysis(request: ReviseRequest) -> ReviseResponse:
    """Re-read the text and apply the student's edits; scores and suggestions are rebuilt."""
    return revise(
        request.text,
        request.target_roles,
        request.confirmed_skill_ids,
        request.removed_skill_ids,
        request.added_skill_ids,
    )


@app.post("/jd-match")
def jd_match(request: JdMatchRequest) -> JdMatchResponse:
    """Compare a job description with a resume's skills. The text is not stored or logged."""
    result = match_job_description(request.jd_text, request.skills)
    index = active_index()
    if index is not None and request.resume_text and semantic_similarity_enabled():
        result = add_jd_semantics(result, index, request.jd_text, request.resume_text)
    return result


@app.post("/roadmap-notes")
def roadmap_notes_endpoint(request: RoadmapNotesRequest) -> RoadmapNotesResponse:
    """A summary and a tip per week for a roadmap, each checked against the plan it was given.

    With the model off, out of quota or down it answers with a status and no notes."""
    taxonomy, _ = load_data()
    return roadmap_notes(request, active_provider(), taxonomy)


@app.post("/recommend-roles")
def recommend(request: RecommendRolesRequest) -> RecommendRolesResponse:
    """Role recommendations from the structured analysis, each checked against it.

    With the model off, out of quota or down it answers with a status and no recommendations."""
    taxonomy, catalogue = load_data()
    return recommend_roles(request, active_provider(), taxonomy, catalogue)


@app.post("/extract")
async def extract(request: Request) -> ExtractResponse:
    """Read a resume file sent as the raw request body (PDF, DOCX or image, at most 5 MB).

    The type is taken from the first bytes. Nothing is stored or logged."""
    declared = request.headers.get("content-length")
    if declared and declared.isdigit() and int(declared) > MAX_UPLOAD_BYTES:
        raise ExtractError("too_large", "The file is larger than 5 MB.", 413)
    chunks: list[bytes] = []
    size = 0
    async for chunk in request.stream():
        size += len(chunk)
        if size > MAX_UPLOAD_BYTES:
            raise ExtractError("too_large", "The file is larger than 5 MB.", 413)
        chunks.append(chunk)
    return await run_in_threadpool(extract_resume, b"".join(chunks))
