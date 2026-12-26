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
    ChatRequest,
    ChatResponse,
    MentorMatch,
    PeerMatch,
)
from recommender import recommend_careers
from supabase_service import fetch_community_members


# Simple in-memory 24-hour cache so repeated queries don't burn Tavily credits
_SEARCH_CACHE: dict[str, tuple[float, list[MentorMatch]]] = {}
_CACHE_TTL_SECONDS = 60 * 60 * 24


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


class _GeminiOutreachDrafts(BaseModel):
    messages: list[str]


async def run_career_agent(payload: AssessmentInput) -> AssessmentResponse:
    """
    Execute the multi-step Hybrid Recommendation & Networking pipeline:
    1. Score careers via weighted taxonomy + Gemini embeddings + grounded LLM reranking
    2. Match similar student peers from YOUTHO community
    3. Search public LinkedIn, Topmate & ADPList mentors with similar starting backgrounds
    4. Draft friendly outreach messages for each mentor
    """
    agent_steps = ["Checked your education, skills, interests, and saved documents."]
    client = _get_gemini_client()
    target_lang = payload.language or "English"

    analysis_summary, recommendations, ai_mode, semantic_used = recommend_careers(
        payload, client=client, use_llm_rerank=True
    )
    if semantic_used:
        agent_steps.append("Computed semantic skill & goal similarity against 12 career paths.")
    agent_steps.append(
        f"Ranked your top 3 best-fit careers, free courses, and roadmaps in {target_lang}."
    )

    top_career = recommendations[0].title if recommendations else "Full-Stack Software Engineer"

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
        analysis_summary=analysis_summary,
        agent_steps=agent_steps,
        recommendations=recommendations,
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

    groq_key = os.getenv("GROQ_API_KEY", "").strip()
    if groq_key:
        try:
            history_msgs = [{"role": m.role, "content": m.content} for m in req.history[-6:]]
            async with httpx.AsyncClient(timeout=15.0) as http:
                groq_resp = await http.post(
                    "https://api.groq.com/openai/v1/chat/completions",
                    headers={"Authorization": f"Bearer {groq_key}", "Content-Type": "application/json"},
                    json={
                        "model": "llama-3.3-70b-versatile",
                        "temperature": 0.5,
                        "messages": [
                            {
                                "role": "system",
                                "content": (
                                    f"You are YOUTHO, a friendly plain-speaking career guide. Always respond in {target_lang}. "
                                    f"Student Context: {req.student_context or 'Not yet assessed.'}"
                                ),
                            },
                            *history_msgs,
                            {"role": "user", "content": req.message},
                        ],
                    },
                )
                groq_resp.raise_for_status()
                reply_text = groq_resp.json()["choices"][0]["message"]["content"].strip()
                if reply_text:
                    return ChatResponse(reply=reply_text, ai_mode="gemini")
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
