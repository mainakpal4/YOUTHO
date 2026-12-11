"""Unified FastAPI backend for YOUTHO Career Assessment, Agentic AI & Networking."""

import os
from dotenv import load_dotenv
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from agent import match_similar_peers, run_career_agent, run_career_chat, search_linkedin_mentors
from models import (
    AssessmentInput,
    AssessmentResponse,
    ChatRequest,
    ChatResponse,
    NetworkQueryInput,
    NetworkResponse,
)

load_dotenv()

app = FastAPI(
    title="YOUTHO AI Career & Networking API",
    description="Agentic AI career assessment, peer similarity matching, and LinkedIn mentor discovery.",
    version="2.0.0",
)

allowed_origin = os.getenv("FRONTEND_ORIGIN", "http://localhost:3000")
app.add_middleware(
    CORSMiddleware,
    allow_origins=[allowed_origin, "http://127.0.0.1:3000"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/health")
async def health_check() -> dict[str, str | bool]:
    """Return server status and active AI/search integrations."""
    return {
        "status": "ok",
        "gemini_configured": bool(os.getenv("GEMINI_API_KEY", "").strip()),
        "tavily_configured": bool(os.getenv("TAVILY_API_KEY", "").strip()),
        "supabase_configured": bool(os.getenv("SUPABASE_URL", "").strip() and os.getenv("SUPABASE_KEY", "").strip()),
    }


@app.post("/api/assess", response_model=AssessmentResponse)
async def assess_student(payload: AssessmentInput) -> AssessmentResponse:
    """Run the multi-step agentic AI career assessment and networking discovery."""
    return await run_career_agent(payload)


@app.post("/api/network/match", response_model=NetworkResponse)
async def match_network(payload: NetworkQueryInput) -> NetworkResponse:
    """Find matching YOUTHO peers and LinkedIn mentors for a target career."""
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
async def chat_coach(payload: ChatRequest) -> ChatResponse:
    """Interactive AI career coach endpoint."""
    return await run_career_chat(payload)
