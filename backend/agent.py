"""Agentic AI Career Strategist, Peer Matcher, and LinkedIn Mentor Finder."""

import json
import os
from typing import Any
from urllib.parse import quote_plus

import httpx
from google import genai
from google.genai import types
from pydantic import BaseModel

from models import (
    AssessmentInput,
    AssessmentResponse,
    CareerRecommendation,
    ChatRequest,
    ChatResponse,
    MentorMatch,
    PeerMatch,
    RoadmapStep,
)
from supabase_service import fetch_community_members


class _GeminiCareerPlan(BaseModel):
    analysis_summary: str
    recommendations: list[CareerRecommendation]


class _GeminiOutreachDrafts(BaseModel):
    messages: list[str]


CURATED_CAREERS: list[dict[str, Any]] = [
    {
        "title": "AI / Machine Learning Engineer",
        "keywords": {"python", "ai", "ml", "machine learning", "data", "math", "pytorch", "tensorflow", "llm", "backend"},
        "summary": "Design and deploy intelligent systems, LLM agents, and predictive models into real-world products.",
        "skill_gaps": ["Model Evaluation & RAG", "FastAPI Model Serving", "Vector Databases (pgvector)"],
        "roadmap": [
            ("Master Python + FastAPI + LLM API structured outputs", "skill", "Weeks 1-2"),
            ("Build an AI career/study tool using RAG and Supabase pgvector", "project", "Weeks 3-5"),
            ("Publish 2 end-to-end projects on GitHub & request feedback from ML mentors", "networking", "Weeks 6-8"),
        ],
    },
    {
        "title": "Full-Stack Software Engineer",
        "keywords": {"javascript", "typescript", "react", "next", "nextjs", "html", "css", "node", "web", "sql", "api"},
        "summary": "Build end-to-end modern web platforms combining interactive React frontends with scalable APIs and databases.",
        "skill_gaps": ["TypeScript & Next.js App Router", "PostgreSQL & Auth Security", "Automated Testing & CI/CD"],
        "roadmap": [
            ("Solidify TypeScript, React, and Next.js App Router fundamentals", "skill", "Weeks 1-2"),
            ("Ship a full-stack CRUD + Auth app on Supabase & Vercel", "project", "Weeks 3-5"),
            ("Contribute to open-source or team up with a hackathon peer", "networking", "Weeks 6-8"),
        ],
    },
    {
        "title": "Data & Product Analytics",
        "keywords": {"sql", "excel", "analytics", "tableau", "powerbi", "statistics", "pandas", "business", "finance", "commerce"},
        "summary": "Turn raw user and business data into clear experiments, dashboards, and product growth decisions.",
        "skill_gaps": ["Advanced SQL Window Functions", "Experimentation & A/B Testing", "Storytelling Dashboards"],
        "roadmap": [
            ("Practice SQL analytics queries and Python Pandas data cleaning", "skill", "Weeks 1-2"),
            ("Create 2 public product metric case studies with interactive charts", "project", "Weeks 3-5"),
            ("Connect with product analysts who pivoted from similar degrees", "networking", "Weeks 6-8"),
        ],
    },
    {
        "title": "UI/UX & Product Design",
        "keywords": {"figma", "design", "ui", "ux", "css", "frontend", "creative", "research", "prototype"},
        "summary": "Craft intuitive digital experiences through user research, wireframing, design systems, and prototyping.",
        "skill_gaps": ["Component Design Systems in Figma", "Usability Testing", "Design-to-Code Handoff"],
        "roadmap": [
            ("Build a reusable component system in Figma", "skill", "Weeks 1-2"),
            ("Redesign an existing student app and document your UX case study", "project", "Weeks 3-5"),
            ("Share case studies for critique with product designers", "networking", "Weeks 6-8"),
        ],
    },
    {
        "title": "Product Management",
        "keywords": {"product", "management", "strategy", "leadership", "communication", "marketing", "bba", "mba", "startup"},
        "summary": "Lead cross-functional engineering and design teams to define roadmaps, solve user problems, and ship impact.",
        "skill_gaps": ["Writing Crisp PRDs", "SQL & Funnel Diagnostics", "Prioritization Frameworks"],
        "roadmap": [
            ("Write 3 structured product teardowns of apps students use daily", "project", "Weeks 1-3"),
            ("Learn basic SQL and analytics instrumentation", "skill", "Weeks 4-5"),
            ("Partner with engineering peers to ship a campus MVP", "networking", "Weeks 6-8"),
        ],
    },
]


def _get_gemini_client() -> genai.Client | None:
    api_key = os.getenv("GEMINI_API_KEY", "").strip()
    if not api_key:
        return None
    return genai.Client(api_key=api_key)


def _tokenize(values: list[str] | str) -> set[str]:
    if isinstance(values, str):
        values = [values]
    tokens: set[str] = set()
    for item in values:
        for word in item.lower().replace("/", " ").replace(",", " ").split():
            cleaned = word.strip(".-_()")
            if len(cleaned) > 1:
                tokens.add(cleaned)
    return tokens


def match_similar_peers(
    education: str,
    skills: list[str],
    interests: list[str],
    target_career: str,
    limit: int = 4,
) -> list[PeerMatch]:
    """Rank YOUTHO community peers by overlapping skills, background, and career goal."""
    student_tokens = _tokenize([education, target_career, *skills, *interests])
    members = fetch_community_members()
    scored: list[PeerMatch] = []

    for m in members:
        if m.get("member_type") != "peer":
            continue
        member_tokens = _tokenize(
            [
                m.get("starting_background", ""),
                m.get("target_career", ""),
                *(m.get("skills") or []),
            ]
        )
        overlap = sorted(student_tokens.intersection(member_tokens))
        career_bonus = 25 if target_career.lower() in m.get("target_career", "").lower() else 0
        raw_score = min(98, 45 + len(overlap) * 12 + career_bonus)

        reason = (
            f"Shared focus in {', '.join(overlap[:3])}"
            if overlap
            else f"Similar journey toward {m.get('target_career', 'tech')}"
        )
        scored.append(
            PeerMatch(
                id=str(m.get("id", "")),
                full_name=m.get("full_name", "Peer"),
                starting_background=m.get("starting_background", ""),
                role_title=m.get("role_title", "Student"),
                company_or_college=m.get("company_or_college", ""),
                skills=m.get("skills") or [],
                target_career=m.get("target_career", ""),
                bio=m.get("bio", ""),
                match_reason=reason,
                similarity_score=raw_score,
            )
        )

    scored.sort(key=lambda p: p.similarity_score, reverse=True)
    return scored[:limit]


async def search_linkedin_mentors(
    education: str,
    skills: list[str],
    target_career: str,
    student_name: str = "Student",
) -> tuple[list[MentorMatch], str]:
    """
    Search for professionals who share a similar background and succeeded in target_career.
    Uses Tavily Web Search (`site:linkedin.com/in`) when TAVILY_API_KEY is configured,
    combined with YOUTHO mentor directory + direct LinkedIn search queries.
    """
    mentors: list[MentorMatch] = []
    search_mode = "directory_and_search_links"
    tavily_key = os.getenv("TAVILY_API_KEY", "").strip()

    query_terms = f'{target_career} {education}'.strip()
    linkedin_query = f'site:linkedin.com/in "{target_career}" {" ".join(skills[:2])}'.strip()

    if tavily_key:
        try:
            async with httpx.AsyncClient(timeout=12.0) as http:
                resp = await http.post(
                    "https://api.tavily.com/search",
                    json={
                        "api_key": tavily_key,
                        "query": linkedin_query,
                        "search_depth": "basic",
                        "max_results": 4,
                    },
                )
                resp.raise_for_status()
                results = resp.json().get("results", [])
                for item in results:
                    url = item.get("url", "")
                    if "linkedin.com/in" not in url:
                        continue
                    title = item.get("title", "LinkedIn Professional").split("|")[0].strip()
                    snippet = (item.get("content") or "")[:180].strip()
                    mentors.append(
                        MentorMatch(
                            name=title,
                            headline=snippet or f"Professional in {target_career}",
                            background_similarity=f"Discovered via live profile search for {target_career} with matching skills.",
                            linkedin_url=url,
                            source="linkedin_live",
                            outreach_message=(
                                f"Hi {title.split()[0]}, I'm {student_name}, currently studying {education or 'in college'} "
                                f"and aiming for a path in {target_career}. Your background stood out to me—would love to connect "
                                f"and ask one quick question about how you transitioned into this role!"
                            ),
                        )
                    )
                if mentors:
                    search_mode = "tavily_live_linkedin"
        except Exception:
            # Gracefully fall through to directory + curated LinkedIn query links
            pass

    # Add matching mentors from YOUTHO directory
    members = fetch_community_members()
    student_tokens = _tokenize([education, target_career, *skills])
    directory_mentors: list[tuple[int, dict[str, Any]]] = []
    for m in members:
        if m.get("member_type") != "mentor":
            continue
        m_tokens = _tokenize([m.get("target_career", ""), m.get("starting_background", ""), *(m.get("skills") or [])])
        score = len(student_tokens.intersection(m_tokens))
        if target_career.lower() in m.get("target_career", "").lower():
            score += 5
        directory_mentors.append((score, m))

    directory_mentors.sort(key=lambda pair: pair[0], reverse=True)
    for _, m in directory_mentors[:3]:
        first_name = m.get("full_name", "there").split()[0]
        mentors.append(
            MentorMatch(
                name=m.get("full_name", "Mentor"),
                headline=f"{m.get('role_title', '')} at {m.get('company_or_college', '')}".strip(),
                background_similarity=f"Started as: {m.get('starting_background', 'Student')} · Skills: {', '.join((m.get('skills') or [])[:4])}",
                linkedin_url=m.get("linkedin_url") or f"https://www.linkedin.com/search/results/people/?keywords={quote_plus(query_terms)}",
                source="youtho_directory",
                outreach_message=(
                    f"Hi {first_name}, I saw your journey from {m.get('starting_background', 'college')} to "
                    f"{m.get('role_title', target_career)}. I'm {student_name} ({education or 'a student'}) building skills in "
                    f"{', '.join(skills[:3]) or target_career}—would really value your advice on breaking in!"
                ),
            )
        )

    # Always provide a targeted LinkedIn search URL tailored to the student's background
    if search_mode != "tavily_live_linkedin":
        encoded_kw = quote_plus(f"{target_career} {education}".strip())
        mentors.append(
            MentorMatch(
                name=f"Explore Live LinkedIn Profiles: {target_career}",
                headline=f"Targeted LinkedIn people search matching '{education or 'Student'}' → '{target_career}'",
                background_similarity="Opens LinkedIn People Search filtered to professionals with this career trajectory.",
                linkedin_url=f"https://www.linkedin.com/search/results/people/?keywords={encoded_kw}",
                source="linkedin_search_link",
                outreach_message=(
                    f"Hi [Name], I noticed you moved from a similar {education or 'academic'} background into {target_career}. "
                    f"I'm {student_name}, working on {', '.join(skills[:2]) or 'relevant projects'}, and would love to connect!"
                ),
            )
        )

    return mentors, search_mode


def _fallback_career_plan(payload: AssessmentInput) -> _GeminiCareerPlan:
    student_tokens = _tokenize([payload.education, payload.field_of_study, payload.goals, *payload.skills, *payload.interests])
    ranked: list[tuple[int, dict[str, Any]]] = []
    for career in CURATED_CAREERS:
        overlap = len(student_tokens.intersection(career["keywords"]))
        score = min(96, 62 + overlap * 8)
        ranked.append((score, career))
    ranked.sort(key=lambda item: item[0], reverse=True)

    recommendations = []
    for score, career in ranked[:3]:
        recommendations.append(
            CareerRecommendation(
                title=career["title"],
                match_score=score,
                summary=career["summary"],
                why_it_fits=(
                    f"Aligns strongly with your {payload.education} background"
                    + (f" and skills in {', '.join(payload.skills[:3])}" if payload.skills else "")
                    + "."
                ),
                skill_gaps=career["skill_gaps"],
                roadmap_steps=[
                    RoadmapStep(title=step[0], category=step[1], timeframe=step[2])
                    for step in career["roadmap"]
                ],
                linkedin_search_query=f'{career["title"]} {payload.field_of_study or payload.education}'.strip(),
            )
        )

    return _GeminiCareerPlan(
        analysis_summary=(
            f"Based on your {payload.education} profile ({payload.experience_level}) and "
            f"{len(payload.uploaded_certificates)} saved document(s), your strongest momentum is toward "
            f"{recommendations[0].title}."
        ),
        recommendations=recommendations,
    )


async def run_career_agent(payload: AssessmentInput) -> AssessmentResponse:
    """
    Execute the multi-step Agentic Career & Networking workflow:
    1. Analyze student profile + documents to rank top 3 career paths (Gemini or Smart Fallback)
    2. Match similar student peers from YOUTHO community
    3. Search public LinkedIn / directory mentors with similar starting backgrounds
    4. Draft personalized outreach messages for each mentor
    """
    agent_steps = ["Step 1: Evaluated student education, skills, interests, and document bank."]
    client = _get_gemini_client()
    ai_mode: str = "smart_fallback"

    if client is not None:
        try:
            prompt = (
                "You are YOUTHO's expert Student Career Strategist.\n"
                "Analyze this student profile and recommend the top 3 optimal career paths.\n"
                "Make recommendations concrete, realistic, and tailored to their starting background.\n\n"
                f"Student Profile JSON:\n{json.dumps(payload.model_dump(), indent=2)}"
            )
            response = client.models.generate_content(
                model="gemini-2.5-flash",
                contents=prompt,
                config=types.GenerateContentConfig(
                    response_mime_type="application/json",
                    response_schema=_GeminiCareerPlan,
                    temperature=0.4,
                ),
            )
            plan = _GeminiCareerPlan.model_validate_json(response.text)
            ai_mode = "gemini_agentic"
            agent_steps.append("Step 2: Gemini AI synthesized top 3 career paths, skill gaps, and 8-week roadmaps.")
        except Exception:
            plan = _fallback_career_plan(payload)
            agent_steps.append("Step 2: Generated top 3 career paths via deterministic career matcher (Gemini fallback).")
    else:
        plan = _fallback_career_plan(payload)
        agent_steps.append("Step 2: Generated top 3 career paths via built-in career matcher (add GEMINI_API_KEY for live LLM).")

    top_career = plan.recommendations[0].title if plan.recommendations else "Software Engineering"

    peers = match_similar_peers(
        education=payload.education,
        skills=payload.skills,
        interests=payload.interests,
        target_career=top_career,
    )
    agent_steps.append(f"Step 3: Matched {len(peers)} peers on YOUTHO with overlapping skills and goals.")

    mentors, search_mode = await search_linkedin_mentors(
        education=payload.education,
        skills=payload.skills,
        target_career=top_career,
        student_name=payload.full_name,
    )
    agent_steps.append(f"Step 4: Discovered {len(mentors)} mentor profiles ({search_mode}) and drafted outreach notes.")

    # Polish mentor outreach messages with Gemini when active
    if client is not None and mentors:
        try:
            mentor_briefs = [{"name": m.name, "headline": m.headline, "similarity": m.background_similarity} for m in mentors]
            outreach_prompt = (
                f"Draft one short, warm, non-generic 2-sentence LinkedIn connection note for each mentor below.\n"
                f"Student: {payload.full_name}, {payload.education}, skills={payload.skills}, target={top_career}.\n"
                f"Mentors: {json.dumps(mentor_briefs)}"
            )
            msg_resp = client.models.generate_content(
                model="gemini-2.5-flash",
                contents=outreach_prompt,
                config=types.GenerateContentConfig(
                    response_mime_type="application/json",
                    response_schema=_GeminiOutreachDrafts,
                    temperature=0.5,
                ),
            )
            drafts = _GeminiOutreachDrafts.model_validate_json(msg_resp.text)
            for idx, msg in enumerate(drafts.messages):
                if idx < len(mentors) and msg.strip():
                    mentors[idx].outreach_message = msg.strip()
        except Exception:
            pass

    return AssessmentResponse(
        analysis_summary=plan.analysis_summary,
        agent_steps=agent_steps,
        recommendations=plan.recommendations,
        mentors=mentors,
        peers=peers,
        ai_mode="gemini_agentic" if ai_mode == "gemini_agentic" else "smart_fallback",
    )


async def run_career_chat(req: ChatRequest) -> ChatResponse:
    """Conversational AI career mentor grounded in the student's current assessment context."""
    client = _get_gemini_client()
    if client is not None:
        try:
            history_text = "\n".join(f"{m.role.upper()}: {m.content}" for m in req.history[-6:])
            prompt = (
                "You are YOUTHO, an encouraging, practical AI career coach for students.\n"
                "Give specific, actionable advice in concise bullet points or short paragraphs.\n"
                f"Student Context: {req.student_context or 'Not yet assessed.'}\n"
                f"Recent Conversation:\n{history_text}\n"
                f"Student Question: {req.message}"
            )
            resp = client.models.generate_content(model="gemini-2.5-flash", contents=prompt)
            if resp.text:
                return ChatResponse(reply=resp.text.strip(), ai_mode="gemini")
        except Exception:
            pass

    msg = req.message.lower()
    if "linkedin" in msg or "network" in msg or "mentor" in msg:
        reply = (
            "To reach out to mentors on LinkedIn effectively: mention one specific thing from their background "
            "that matches yours, state your current project/goal in 1 sentence, and ask a 5-minute question instead of "
            "'can you refer me?'. Check the Network tab for pre-drafted messages!"
        )
    elif "resume" in msg or "certificate" in msg or "project" in msg:
        reply = (
            "Upload your certificates and project PDFs in the Document Bank to boost your Success-o-meter, "
            "then highlight measurable outcomes (e.g., users helped, accuracy, or speed) rather than just course names."
        )
    else:
        reply = (
            "I'm ready to help you plan your career path! Run the Career Assessment first to unlock your top 3 "
            "matched roles, skill-gap roadmap, and mentor outreach templates. (Add GEMINI_API_KEY in backend/.env for full AI coaching.)"
        )
    return ChatResponse(reply=reply, ai_mode="smart_fallback")
