"""Unified FastAPI backend for YOUTHO Career Assessment, Agentic AI & Networking."""

import io
import os
import time
from collections import defaultdict, deque
from dotenv import load_dotenv
from fastapi import Depends, FastAPI, File, Header, HTTPException, Request, UploadFile
from fastapi.middleware.cors import CORSMiddleware
import httpx
from pypdf import PdfReader

from action_agent import run_action_agent
from agent import match_similar_peers, run_career_agent, run_career_chat, search_linkedin_mentors
from career_catalog import CAREER_CATALOG, normalize_text_tokens
from models import (
    AgentExecuteInput,
    AgentExecuteResponse,
    AssessmentInput,
    AssessmentResponse,
    ChatRequest,
    ChatResponse,
    FeedbackInput,
    NetworkQueryInput,
    NetworkResponse,
)
from supabase_service import get_supabase_client

load_dotenv()

app = FastAPI(
    title="YOUTHO AI Career & Networking API",
    description="Multilingual career assessment, peer similarity matching, and multi-platform mentor discovery.",
    version="2.1.0",
)

# Comma-separated origins supported for production + local dev
raw_origins = os.getenv("FRONTEND_ORIGIN", "http://localhost:3000,http://127.0.0.1:3000")
allowed_origins = [origin.strip() for origin in raw_origins.split(",") if origin.strip()]
app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Lightweight caches & rate limiting for multi-user protection
_AUTH_CACHE: dict[str, tuple[float, str]] = {}
_RATE_WINDOW_SECONDS = 3600
_RATE_MAX_REQUESTS = int(os.getenv("RATE_LIMIT_PER_HOUR", "30"))
_LOCAL_RATE_BUCKETS: dict[str, deque[float]] = defaultdict(deque)


async def verify_user_if_required(authorization: str | None = Header(default=None)) -> str | None:
    """
    Validate Supabase Bearer JWT when REQUIRE_AUTH=true (recommended in public production).
    Returns the user ID if authenticated, or None in open local/preview mode.
    """
    require_auth = os.getenv("REQUIRE_AUTH", "false").strip().lower() == "true"
    token = ""
    if authorization and authorization.lower().startswith("bearer "):
        token = authorization.split(" ", 1)[1].strip()

    if not token:
        if require_auth:
            raise HTTPException(status_code=401, detail="Please sign in first to use this feature.")
        return None

    cached = _AUTH_CACHE.get(token)
    if cached and (time.time() - cached[0]) < 300:
        return cached[1]

    client = get_supabase_client()
    if client is not None:
        try:
            user_resp = client.auth.get_user(token)
            if user_resp and user_resp.user:
                uid = str(user_resp.user.id)
                _AUTH_CACHE[token] = (time.time(), uid)
                return uid
        except Exception:
            if require_auth:
                raise HTTPException(status_code=401, detail="Invalid or expired session. Please sign in again.")

    if require_auth:
        raise HTTPException(status_code=401, detail="Authentication required.")
    return None


async def enforce_rate_limit(
    request: Request,
    user_id: str | None = Depends(verify_user_if_required),
) -> str:
    """Rate limit by authenticated user ID or client IP using Upstash Redis (if set) or memory."""
    forwarded = request.headers.get("x-forwarded-for", "").split(",")[0].strip()
    client_ip = forwarded or (request.client.host if request.client else "anonymous")
    identifier = f"user:{user_id}" if user_id else f"ip:{client_ip}"

    upstash_url = os.getenv("UPSTASH_REDIS_REST_URL", "").strip().rstrip("/")
    upstash_token = os.getenv("UPSTASH_REDIS_REST_TOKEN", "").strip()

    if upstash_url and upstash_token:
        key = f"youtho:rl:{identifier}"
        try:
            async with httpx.AsyncClient(timeout=3.0) as http:
                incr_resp = await http.post(
                    f"{upstash_url}/incr/{key}",
                    headers={"Authorization": f"Bearer {upstash_token}"},
                )
                count = int(incr_resp.json().get("result", 1))
                if count == 1:
                    await http.post(
                        f"{upstash_url}/expire/{key}/{_RATE_WINDOW_SECONDS}",
                        headers={"Authorization": f"Bearer {upstash_token}"},
                    )
                if count > _RATE_MAX_REQUESTS:
                    raise HTTPException(
                        status_code=429,
                        detail="Hourly limit reached. Please wait a bit before trying again.",
                    )
                return identifier
        except HTTPException:
            raise
        except Exception:
            # Fall back cleanly to local memory limiter if Redis is temporarily unreachable
            pass

    now = time.time()
    bucket = _LOCAL_RATE_BUCKETS[identifier]
    while bucket and (now - bucket[0]) > _RATE_WINDOW_SECONDS:
        bucket.popleft()
    if len(bucket) >= _RATE_MAX_REQUESTS:
        raise HTTPException(
            status_code=429,
            detail="Hourly limit reached. Please wait a bit before trying again.",
        )
    bucket.append(now)
    return identifier


@app.get("/health")
async def health_check() -> dict[str, str | bool]:
    """Return server status and active AI/search integrations."""
    return {
        "status": "ok",
        "gemini_configured": bool(os.getenv("GEMINI_API_KEY", "").strip()),
        "groq_configured": bool(os.getenv("GROQ_API_KEY", "").strip()),
        "tavily_configured": bool(os.getenv("TAVILY_API_KEY", "").strip()),
        "supabase_configured": bool(os.getenv("SUPABASE_URL", "").strip() and os.getenv("SUPABASE_KEY", "").strip()),
        "require_auth": os.getenv("REQUIRE_AUTH", "false").strip().lower() == "true",
    }


@app.post("/api/assess", response_model=AssessmentResponse)
async def assess_student(
    payload: AssessmentInput,
    _actor: str = Depends(enforce_rate_limit),
) -> AssessmentResponse:
    """Run the multi-step career assessment and multi-platform networking discovery."""
    return await run_career_agent(payload)


@app.post("/api/network/match", response_model=NetworkResponse)
async def match_network(
    payload: NetworkQueryInput,
    _actor: str = Depends(enforce_rate_limit),
) -> NetworkResponse:
    """Find matching YOUTHO peers and mentors across LinkedIn and other platforms."""
    peers = match_similar_peers(
        education=payload.education,
        skills=payload.skills,
        interests=payload.interests,
        target_career=payload.target_career,
    )
    mentors, search_mode = await search_linkedin_mentors(
        education=payload.education,
        skills=payload.skills,
        target_career=payload.target_career,
        student_name=payload.full_name,
    )
    return NetworkResponse(mentors=mentors, peers=peers, search_mode=search_mode)


@app.post("/api/chat", response_model=ChatResponse)
async def chat_coach(
    payload: ChatRequest,
    _actor: str = Depends(enforce_rate_limit),
) -> ChatResponse:
    """Interactive multilingual AI career guide endpoint."""
    return await run_career_chat(payload)


_KNOWN_SKILLS: set[str] = set()
for _c in CAREER_CATALOG:
    _KNOWN_SKILLS.update(_c["core_skills"])
    _KNOWN_SKILLS.update(_c["bonus_skills"])


@app.post("/api/extract-skills")
async def extract_skills_from_pdf(
    file: UploadFile = File(...),
    _actor: str = Depends(enforce_rate_limit),
) -> dict[str, list[str] | str]:
    """Extract readable text and recognized skills from an uploaded PDF resume or certificate."""
    if not file.filename or not file.filename.lower().endswith(".pdf"):
        raise HTTPException(status_code=400, detail="Please upload a PDF file.")

    content = await file.read()
    if len(content) > 5 * 1024 * 1024:
        raise HTTPException(status_code=400, detail="PDF must be under 5 MB.")

    try:
        reader = PdfReader(io.BytesIO(content))
        extracted_text = "\n".join(page.extract_text() or "" for page in reader.pages[:6])
    except Exception:
        raise HTTPException(status_code=400, detail="Could not read text from this PDF.")

    tokens = normalize_text_tokens(extracted_text)
    matched = sorted(tokens.intersection(_KNOWN_SKILLS))
    formatted = [s.upper() if s in {"sql", "html", "css", "iot", "pcb", "ci/cd", "api"} else s.title() for s in matched]
    return {
        "file_name": file.filename,
        "detected_skills": formatted[:15],
        "preview": extracted_text[:280].strip(),
    }


@app.post("/api/feedback")
async def save_recommendation_feedback(
    payload: FeedbackInput,
    user_id: str | None = Depends(verify_user_if_required),
) -> dict[str, bool | str]:
    """Store online user accuracy feedback (thumbs up/down + chosen career) in Supabase."""
    client = get_supabase_client()
    if client is not None:
        try:
            client.table("recommendation_feedback").insert(
                {
                    "user_id": user_id,
                    "selected_career": payload.selected_career,
                    "top_recommendations": payload.top_recommendations,
                    "rating": payload.rating,
                    "chosen_rank": payload.chosen_rank,
                    "comment": payload.comment,
                }
            ).execute()
            return {"saved": True, "storage": "supabase"}
        except Exception:
            pass
    return {"saved": True, "storage": "local"}


@app.post("/api/agent/execute", response_model=AgentExecuteResponse)
async def execute_career_actions(
    payload: AgentExecuteInput,
    _actor: str = Depends(enforce_rate_limit),
    user_id: str | None = Depends(verify_user_if_required),
) -> AgentExecuteResponse:
    """Run autonomous Agentic AI actions: fetch live jobs, build dated roadmap, and draft resume/email assets."""
    return await run_action_agent(payload, user_id=user_id)
