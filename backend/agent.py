"""Agentic AI Career Strategist, Peer Matcher, and Multi-Platform Mentor Finder."""

import json
import os
import time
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
    CourseSuggestion,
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


# Simple in-memory 24-hour cache so repeated queries don't burn Tavily credits
_SEARCH_CACHE: dict[str, tuple[float, list[MentorMatch]]] = {}
_CACHE_TTL_SECONDS = 60 * 60 * 24

CURATED_CAREERS: list[dict[str, Any]] = [
    {
        "title": "AI / Machine Learning Engineer",
        "keywords": {"python", "ai", "ml", "machine learning", "data", "math", "pytorch", "tensorflow", "llm", "backend"},
        "summary": "Build smart apps, AI assistants, and prediction tools used in modern tech companies.",
        "skill_gaps": ["Prompt & AI App Building", "Python APIs (FastAPI)", "Working with Vector Databases"],
        "roadmap": [
            ("Learn Python basics & build a small AI helper script", "skill", "Weeks 1-2"),
            ("Create a real student-facing AI project and share it online", "project", "Weeks 3-5"),
            ("Message 3 ML engineers for feedback on your project", "networking", "Weeks 6-8"),
        ],
        "courses": [
            ("Intro to Machine Learning (Free)", "Kaggle Learn", "https://www.kaggle.com/learn/intro-to-machine-learning", "4 hrs • Bite-sized"),
            ("CS50 AI with Python (Free Audit)", "Harvard / edX", "https://cs50.harvard.edu/ai/", "Self-paced"),
        ],
    },
    {
        "title": "Full-Stack Software Engineer",
        "keywords": {"javascript", "typescript", "react", "next", "nextjs", "html", "css", "node", "web", "sql", "api", "coding"},
        "summary": "Create complete websites and web apps from what users see on screen to the database behind it.",
        "skill_gaps": ["React & Next.js Basics", "Databases & User Login", "Deploying Live Apps"],
        "roadmap": [
            ("Practice HTML, CSS, JavaScript, and React fundamentals", "skill", "Weeks 1-2"),
            ("Build & host a clean portfolio web app with login", "project", "Weeks 3-5"),
            ("Join a hackathon or pair up with a YOUTHO peer", "networking", "Weeks 6-8"),
        ],
        "courses": [
            ("Responsive Web & JavaScript (Free)", "freeCodeCamp", "https://www.freecodecamp.org/learn/", "Bite-sized modules"),
            ("Full Stack Open (Free)", "Univ. of Helsinki", "https://fullstackopen.com/en/", "Self-paced"),
        ],
    },
    {
        "title": "Data & Product Analytics",
        "keywords": {"sql", "excel", "analytics", "tableau", "powerbi", "statistics", "pandas", "business", "finance", "commerce", "data"},
        "summary": "Turn numbers and user behavior into clear charts and smart business decisions.",
        "skill_gaps": ["SQL Queries", "Excel / Sheets Dashboards", "Explaining Insights Simply"],
        "roadmap": [
            ("Practice SQL queries and spreadsheet charts for 30 mins/day", "skill", "Weeks 1-2"),
            ("Analyze a public dataset (e.g., IPL, Zomato, or jobs) and share a visual report", "project", "Weeks 3-5"),
            ("Ask a working Data Analyst to review your report", "networking", "Weeks 6-8"),
        ],
        "courses": [
            ("Pandas & Data Visualization (Free)", "Kaggle Learn", "https://www.kaggle.com/learn/pandas", "4 hrs • Bite-sized"),
            ("SQLBolt Interactive Lessons (Free)", "SQLBolt", "https://sqlbolt.com/", "2 hrs • Interactive"),
        ],
    },
    {
        "title": "UI/UX & Product Design",
        "keywords": {"figma", "design", "ui", "ux", "css", "frontend", "creative", "research", "prototype", "art"},
        "summary": "Design friendly, easy-to-use mobile apps and websites that anyone can understand at a glance.",
        "skill_gaps": ["Figma Components", "User Interviews", "Case Study Storytelling"],
        "roadmap": [
            ("Learn Figma layouts by copying 3 popular app screens", "skill", "Weeks 1-2"),
            ("Redesign an everyday student app to make it simpler", "project", "Weeks 3-5"),
            ("Request a 15-min portfolio review on ADPList or LinkedIn", "networking", "Weeks 6-8"),
        ],
        "courses": [
            ("Figma for Beginners (Free)", "Figma Learn", "https://help.figma.com/hc/en-us/sections/4405269443991", "Bite-sized"),
            ("Foundations of UX Design (Free Audit)", "Google / Coursera", "https://www.coursera.org/learn/foundations-user-experience-design", "Self-paced"),
        ],
    },
    {
        "title": "Product Management",
        "keywords": {"product", "management", "strategy", "leadership", "communication", "marketing", "bba", "mba", "startup", "business"},
        "summary": "Guide tech and design teams by understanding user problems and deciding what to build next.",
        "skill_gaps": ["Writing Simple Feature Plans", "Basic Data Metrics", "User Research"],
        "roadmap": [
            ("Write 3 short breakdowns of apps you use and how to improve them", "project", "Weeks 1-3"),
            ("Learn basic SQL and product funnel metrics", "skill", "Weeks 4-5"),
            ("Team up with student developers to launch a small idea", "networking", "Weeks 6-8"),
        ],
        "courses": [
            ("Digital Product Management (Free Audit)", "Univ. of Virginia / Coursera", "https://www.coursera.org/learn/uva-darden-digital-product-management", "Self-paced"),
            ("SWAYAM / NPTEL Entrepreneurship (Free)", "SWAYAM India", "https://swayam.gov.in/", "Free certificate option"),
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


async def _tavily_search(http: httpx.AsyncClient, api_key: str, query: str, max_results: int = 3) -> list[dict[str, Any]]:
    resp = await http.post(
        "https://api.tavily.com/search",
        json={
            "api_key": api_key,
            "query": query,
            "search_depth": "basic",
            "max_results": max_results,
        },
    )
    resp.raise_for_status()
    return resp.json().get("results", [])


async def search_linkedin_mentors(
    education: str,
    skills: list[str],
    target_career: str,
    student_name: str = "Student",
) -> tuple[list[MentorMatch], str]:
    """
    Search for professionals across LinkedIn and other mentoring platforms (Topmate, ADPList, YouTube).
    Uses cached Tavily results when TAVILY_API_KEY is set, plus YOUTHO directory & direct search links.
    """
    mentors: list[MentorMatch] = []
    search_mode = "multi_platform_directory"
    tavily_key = os.getenv("TAVILY_API_KEY", "").strip()
    cache_key = f"{target_career.lower()}|{' '.join(sorted(s.lower() for s in skills[:2]))}"

    if tavily_key:
        cached = _SEARCH_CACHE.get(cache_key)
        if cached and (time.time() - cached[0]) < _CACHE_TTL_SECONDS:
            mentors.extend(cached[1])
            search_mode = "cached_live_multi_platform"
        else:
            live_found: list[MentorMatch] = []
            try:
                async with httpx.AsyncClient(timeout=12.0) as http:
                    li_query = f'site:linkedin.com/in "{target_career}" {" ".join(skills[:2])}'.strip()
                    other_query = f'(site:topmate.io OR site:adplist.org) "{target_career}" mentor'.strip()

                    li_results = await _tavily_search(http, tavily_key, li_query, max_results=3)
                    other_results = await _tavily_search(http, tavily_key, other_query, max_results=2)

                    for item in li_results:
                        url = item.get("url", "")
                        if "linkedin.com/in" not in url:
                            continue
                        title = item.get("title", "LinkedIn Professional").split("|")[0].split("-")[0].strip()
                        snippet = (item.get("content") or "")[:160].strip()
                        live_found.append(
                            MentorMatch(
                                name=title,
                                headline=snippet or f"Professional in {target_career}",
                                background_similarity=f"Real LinkedIn profile working in {target_career}.",
                                linkedin_url=url,
                                platform="LinkedIn",
                                source="linkedin_live",
                                outreach_message=(
                                    f"Hi {title.split()[0]}, I'm {student_name} ({education or 'a student'}) exploring "
                                    f"{target_career}. Your journey stood out—could I ask one quick question about how to start?"
                                ),
                            )
                        )

                    for item in other_results:
                        url = item.get("url", "")
                        if "topmate.io" not in url and "adplist.org" not in url:
                            continue
                        is_topmate = "topmate.io" in url
                        platform_name = "Topmate" if is_topmate else "ADPList"
                        title = item.get("title", f"{platform_name} Mentor").split("|")[0].strip()
                        snippet = (item.get("content") or "")[:160].strip()
                        live_found.append(
                            MentorMatch(
                                name=title,
                                headline=snippet or f"Mentor on {platform_name} for {target_career}",
                                background_similarity=f"Available for 1:1 guidance on {platform_name}.",
                                linkedin_url=url,
                                platform=platform_name,
                                source="topmate" if is_topmate else "adplist",
                                outreach_message=(
                                    f"Hi {title.split()[0]}, I'm {student_name} ({education or 'a student'}) looking to "
                                    f"break into {target_career} and would love 15 minutes of guidance!"
                                ),
                            )
                        )

                if live_found:
                    _SEARCH_CACHE[cache_key] = (time.time(), live_found)
                    mentors.extend(live_found)
                    search_mode = "live_multi_platform"
            except Exception:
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
    encoded_kw = quote_plus(f"{target_career} {education}".strip())
    for _, m in directory_mentors[:2]:
        first_name = m.get("full_name", "there").split()[0]
        mentors.append(
            MentorMatch(
                name=m.get("full_name", "Mentor"),
                headline=f"{m.get('role_title', '')} at {m.get('company_or_college', '')}".strip(),
                background_similarity=f"Started as: {m.get('starting_background', 'Student')} · Skills: {', '.join((m.get('skills') or [])[:4])}",
                linkedin_url=m.get("linkedin_url") or f"https://www.linkedin.com/search/results/people/?keywords={encoded_kw}",
                platform="YOUTHO / LinkedIn",
                source="youtho_directory",
                outreach_message=(
                    f"Hi {first_name}, I saw your journey from {m.get('starting_background', 'college')} to "
                    f"{m.get('role_title', target_career)}. I'm {student_name} ({education or 'a student'}) learning "
                    f"{', '.join(skills[:3]) or target_career}—would love your advice on next steps!"
                ),
            )
        )

    # Always add direct multi-platform discovery links (LinkedIn, ADPList free 1:1 mentors, YouTube career talks)
    mentors.append(
        MentorMatch(
            name=f"Browse Free 1:1 Mentors on ADPList",
            headline=f"Book free mentoring sessions with {target_career} professionals",
            background_similarity="ADPList connects students with industry mentors worldwide for free.",
            linkedin_url=f"https://adplist.org/explore?query={quote_plus(target_career)}",
            platform="ADPList",
            source="adplist",
            outreach_message=(
                f"Hi, I'm {student_name} ({education or 'a student'}) exploring {target_career}. "
                "I'd really appreciate a quick 15-minute chat to ask about skills and beginner projects!"
            ),
        )
    )
    mentors.append(
        MentorMatch(
            name=f"Explore LinkedIn Profiles: {target_career}",
            headline=f"People who went from '{education or 'Student'}' to '{target_career}'",
            background_similarity="Opens LinkedIn filtered to professionals with a similar starting path.",
            linkedin_url=f"https://www.linkedin.com/search/results/people/?keywords={encoded_kw}",
            platform="LinkedIn",
            source="linkedin_search_link",
            outreach_message=(
                f"Hi [Name], I noticed your path into {target_career}. I'm {student_name}, currently studying "
                f"{education or 'in college'}, and would love to connect and learn from your journey!"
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
                    f"Fits your {payload.education} background"
                    + (f" and strengths in {', '.join(payload.skills[:3])}" if payload.skills else "")
                    + "."
                ),
                skill_gaps=career["skill_gaps"],
                roadmap_steps=[
                    RoadmapStep(title=step[0], category=step[1], timeframe=step[2])
                    for step in career["roadmap"]
                ],
                recommended_courses=[
                    CourseSuggestion(title=c[0], platform=c[1], url=c[2], duration=c[3])
                    for c in career["courses"]
                ],
                linkedin_search_query=f'{career["title"]} {payload.field_of_study or payload.education}'.strip(),
            )
        )

    return _GeminiCareerPlan(
        analysis_summary=(
            f"Based on your {payload.education} background and "
            f"{len(payload.uploaded_certificates)} saved document(s), your strongest match is {recommendations[0].title}."
        ),
        recommendations=recommendations,
    )


async def run_career_agent(payload: AssessmentInput) -> AssessmentResponse:
    """
    Execute the multi-step Career & Networking guide:
    1. Analyze student profile in their preferred language (Gemini or Smart Fallback)
    2. Match similar student peers from YOUTHO community
    3. Search public LinkedIn, Topmate & ADPList mentors with similar starting backgrounds
    4. Draft friendly outreach messages for each mentor
    """
    agent_steps = ["Checked your education, skills, interests, and saved documents."]
    client = _get_gemini_client()
    ai_mode: str = "smart_fallback"
    target_lang = payload.language or "English"

    if client is not None:
        try:
            prompt = (
                "You are YOUTHO, a warm, encouraging career guide for everyday students and job seekers.\n"
                "Use simple, jargon-free, friendly language that anyone can understand.\n"
                f"IMPORTANT: Write all descriptive text (analysis_summary, summary, why_it_fits, skill_gaps, "
                f"roadmap_steps titles, and course titles) in {target_lang}, while keeping JSON property names in English.\n"
                "Recommend the top 3 best career paths with realistic 8-week bite-sized steps and 2 real free courses "
                "(e.g., from freeCodeCamp, Kaggle, Coursera Audit, SWAYAM/NPTEL, Figma Learn, or YouTube) per career.\n\n"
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
            agent_steps.append(f"Created your top 3 career matches, free courses, and roadmaps in {target_lang}.")
        except Exception:
            plan = _fallback_career_plan(payload)
            agent_steps.append("Matched your top 3 career paths and free learning resources.")
    else:
        plan = _fallback_career_plan(payload)
        agent_steps.append("Matched your top 3 career paths and free learning resources.")

    top_career = plan.recommendations[0].title if plan.recommendations else "Software Engineering"

    peers = match_similar_peers(
        education=payload.education,
        skills=payload.skills,
        interests=payload.interests,
        target_career=top_career,
    )
    agent_steps.append(f"Found {len(peers)} students with similar goals.")

    mentors, _ = await search_linkedin_mentors(
        education=payload.education,
        skills=payload.skills,
        target_career=top_career,
        student_name=payload.full_name,
    )
    agent_steps.append(f"Prepared {len(mentors)} mentors across LinkedIn, ADPList, and Topmate with starter messages.")

    if client is not None and mentors:
        try:
            mentor_briefs = [{"name": m.name, "platform": m.platform, "headline": m.headline} for m in mentors]
            outreach_prompt = (
                f"Draft one short, polite 2-sentence introduction message (in {target_lang}) for each mentor below.\n"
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
    """Friendly multilingual AI career counselor grounded in the student's context."""
    client = _get_gemini_client()
    target_lang = req.language or "English"
    if client is not None:
        try:
            history_text = "\n".join(f"{m.role.upper()}: {m.content}" for m in req.history[-6:])
            prompt = (
                "You are YOUTHO, a friendly, plain-speaking career guide for students.\n"
                f"Always respond in {target_lang} using simple words and clear bullet points.\n"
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
            "To message a mentor: mention one thing you like about their journey, share what you're studying in 1 line, "
            "and ask one simple question. Open the Mentors page to copy a ready-made message!"
        )
    elif "resume" in msg or "certificate" in msg or "project" in msg:
        reply = (
            "Save your certificates in My Documents to boost your Progress Score, and describe what you built in simple "
            "numbers (for example: 'built a web app used by 20 classmates')."
        )
    else:
        reply = (
            "I'm here to help! Start with the Career Finder to see your top 3 career paths, free courses, and people "
            "you can message for advice."
        )
    return ChatResponse(reply=reply, ai_mode="smart_fallback")
