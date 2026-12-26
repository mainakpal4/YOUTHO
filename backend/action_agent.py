"""Autonomous Agentic AI Action Runner using Groq tool-calling + real external & DB tools."""

from datetime import date, timedelta
import json
import os
from typing import Any
from urllib.parse import quote_plus

import httpx

from models import AgentExecuteInput, AgentExecuteResponse, DatedTaskItem, OpportunityItem
from supabase_service import get_supabase_client

TOOL_DEFINITIONS: list[dict[str, Any]] = [
    {
        "type": "function",
        "function": {
            "name": "fetch_live_opportunities",
            "description": "Search live entry-level jobs and internships matching the student's target career.",
            "parameters": {
                "type": "object",
                "properties": {
                    "target_career": {"type": "string"},
                    "skills": {"type": "array", "items": {"type": "string"}},
                },
                "required": ["target_career"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "build_dated_study_plan",
            "description": "Create concrete dated weekly tasks to close the student's skill gaps and save them.",
            "parameters": {
                "type": "object",
                "properties": {
                    "target_career": {"type": "string"},
                    "skill_gaps": {"type": "array", "items": {"type": "string"}},
                },
                "required": ["target_career", "skill_gaps"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "generate_career_assets",
            "description": "Draft tailored ATS resume bullet points and a cold application/mentor outreach email.",
            "parameters": {
                "type": "object",
                "properties": {
                    "full_name": {"type": "string"},
                    "education": {"type": "string"},
                    "skills": {"type": "array", "items": {"type": "string"}},
                    "certificates": {"type": "array", "items": {"type": "string"}},
                    "target_career": {"type": "string"},
                },
                "required": ["target_career"],
            },
        },
    },
]


async def _tool_fetch_live_opportunities(target_career: str, skills: list[str] | None = None) -> list[OpportunityItem]:
    items: list[OpportunityItem] = []
    search_term = target_career.split("/")[0].strip()

    # 1. Free Remotive Public Jobs API (no API key needed)
    try:
        async with httpx.AsyncClient(timeout=8.0) as http:
            resp = await http.get(
                "https://remotive.com/api/remote-jobs",
                params={"search": search_term, "limit": 4},
            )
            if resp.status_code == 200:
                for job in resp.json().get("jobs", [])[:3]:
                    items.append(
                        OpportunityItem(
                            title=job.get("title", target_career),
                            company=job.get("company_name", "Remote Company"),
                            location=job.get("candidate_required_location", "Remote"),
                            url=job.get("url", "https://remotive.com"),
                            source="Remotive",
                        )
                    )
    except Exception:
        pass

    # 2. Tavily Live Internship/Entry-level Search (when TAVILY_API_KEY is configured)
    tavily_key = os.getenv("TAVILY_API_KEY", "").strip()
    if tavily_key and len(items) < 5:
        try:
            skill_hint = " ".join((skills or [])[:2])
            query = f'"{search_term}" internship OR entry level apply {skill_hint}'.strip()
            async with httpx.AsyncClient(timeout=10.0) as http:
                t_resp = await http.post(
                    "https://api.tavily.com/search",
                    json={"api_key": tavily_key, "query": query, "search_depth": "basic", "max_results": 3},
                )
                if t_resp.status_code == 200:
                    for res in t_resp.json().get("results", [])[:3]:
                        url = res.get("url", "")
                        if not url:
                            continue
                        items.append(
                            OpportunityItem(
                                title=(res.get("title") or f"{search_term} Opportunity")[:90],
                                company="Live Web Listing",
                                location="Check listing",
                                url=url,
                                source="Live Search",
                            )
                        )
        except Exception:
            pass

    if not items:
        q = quote_plus(f"{search_term} internship entry level")
        items.append(
            OpportunityItem(
                title=f"Search {search_term} Internships on Internshala",
                company="Internshala",
                location="India / Remote",
                url=f"https://internshala.com/internships/keywords-{quote_plus(search_term.lower())}/",
                source="Job Board",
            )
        )
        items.append(
            OpportunityItem(
                title=f"Search {search_term} Jobs on LinkedIn",
                company="LinkedIn Jobs",
                location="Worldwide / India",
                url=f"https://www.linkedin.com/jobs/search/?keywords={q}",
                source="LinkedIn",
            )
        )

    return items[:5]


def _tool_build_dated_study_plan(
    target_career: str,
    skill_gaps: list[str],
    user_id: str | None = None,
    save_to_db: bool = True,
) -> tuple[list[DatedTaskItem], bool]:
    today = date.today()
    gaps = skill_gaps[:3] or ["Core fundamentals", "Portfolio project", "Interview prep"]

    schedule = [
        (7, f"Learn core basics: {gaps[0]}", "skill"),
        (14, f"Complete a bite-sized practice exercise on {gaps[0]}", "skill"),
        (21, f"Study & apply: {gaps[1] if len(gaps) > 1 else target_career}", "skill"),
        (35, f"Build 1 mini portfolio project for {target_career}", "project"),
        (42, f"Upload project proof/certificate to YOUTHO Document Bank", "certification"),
        (49, f"Message 2 mentors on LinkedIn/ADPList for project feedback", "networking"),
    ]

    tasks = [
        DatedTaskItem(
            title=f"{label} (Due { (today + timedelta(days=offset)).isoformat() })",
            category=cat,
            due_date=(today + timedelta(days=offset)).isoformat(),
        )
        for offset, label, cat in schedule
    ]

    saved = False
    if save_to_db and user_id:
        client = get_supabase_client()
        if client is not None:
            try:
                client.table("roadmap_tasks").insert(
                    [
                        {
                            "user_id": user_id,
                            "career_title": target_career,
                            "title": t.title,
                            "category": t.category,
                            "completed": False,
                        }
                        for t in tasks
                    ]
                ).execute()
                saved = True
            except Exception:
                saved = False

    return tasks, saved


def _tool_generate_career_assets(
    full_name: str,
    education: str,
    skills: list[str],
    certificates: list[str],
    target_career: str,
) -> tuple[list[str], str, str]:
    skill_str = ", ".join(skills[:5]) if skills else "problem solving and core fundamentals"
    cert_note = f"Backed by verified credential(s): {', '.join(certificates[:2])}." if certificates else ""

    bullets = [
        f"Applying {skill_str} from {education or 'academic coursework'} to build practical {target_career} solutions.",
        f"Designed and documented hands-on mini-projects aligned with {target_career} workflows and user needs.",
        cert_note or f"Actively completing structured weekly milestones and peer reviews toward {target_career} readiness.",
    ]
    subject = f"Aspiring {target_career} ({education or 'Student'}) — Seeking 10-Min Advice"
    body = (
        f"Hi [Name],\n\n"
        f"I'm {full_name}, currently pursuing {education or 'my studies'} with hands-on skills in {skill_str}. "
        f"I'm working toward a role in {target_career} and have mapped out my next 8 weeks of projects.\n\n"
        f"Could I ask one quick question about what helped you most when you were starting out?\n\n"
        f"Best regards,\n{full_name}"
    )
    return bullets, subject, body


async def run_action_agent(payload: AgentExecuteInput, user_id: str | None = None) -> AgentExecuteResponse:
    """
    Execute an autonomous tool-calling Agentic AI loop using Groq (`openai/gpt-oss-120b`),
    performing real actions on behalf of the student.
    """
    trace: list[str] = []
    opportunities: list[OpportunityItem] = []
    dated_tasks: list[DatedTaskItem] = []
    tasks_saved = False
    resume_bullets: list[str] = []
    email_subject = ""
    email_body = ""
    summary = ""
    ai_mode: str = "smart_fallback"

    groq_key = os.getenv("GROQ_API_KEY", "").strip()
    if groq_key:
        try:
            messages: list[dict[str, Any]] = [
                {
                    "role": "system",
                    "content": (
                        "You are YOUTHO's autonomous Career Action Agent. "
                        "Your job is to ACTUALLY execute helpful tasks for the student by calling ALL 3 tools: "
                        "1) fetch_live_opportunities, 2) build_dated_study_plan, 3) generate_career_assets. "
                        f"After the tools finish, write a concise 2-sentence action summary in {payload.language or 'English'}."
                    ),
                },
                {
                    "role": "user",
                    "content": json.dumps(payload.model_dump()),
                },
            ]

            async with httpx.AsyncClient(timeout=20.0) as http:
                for _step in range(4):
                    resp = await http.post(
                        "https://api.groq.com/openai/v1/chat/completions",
                        headers={"Authorization": f"Bearer {groq_key}", "Content-Type": "application/json"},
                        json={
                            "model": "openai/gpt-oss-120b",
                            "messages": messages,
                            "tools": TOOL_DEFINITIONS,
                            "tool_choice": "auto",
                            "temperature": 0.2,
                        },
                    )
                    resp.raise_for_status()
                    msg = resp.json()["choices"][0]["message"]
                    messages.append(msg)

                    tool_calls = msg.get("tool_calls") or []
                    if not tool_calls:
                        summary = (msg.get("content") or "").strip()
                        ai_mode = "groq_tool_agent"
                        break

                    for tc in tool_calls:
                        fn_name = tc["function"]["name"]
                        args = json.loads(tc["function"].get("arguments") or "{}")
                        if fn_name == "fetch_live_opportunities":
                            opportunities = await _tool_fetch_live_opportunities(
                                args.get("target_career", payload.target_career),
                                args.get("skills", payload.skills),
                            )
                            trace.append(f"Tool 1 (fetch_live_opportunities): Found {len(opportunities)} open opportunities.")
                            tool_result = [o.model_dump() for o in opportunities]
                        elif fn_name == "build_dated_study_plan":
                            dated_tasks, tasks_saved = _tool_build_dated_study_plan(
                                args.get("target_career", payload.target_career),
                                args.get("skill_gaps", payload.skill_gaps),
                                user_id=user_id,
                                save_to_db=payload.save_to_progress,
                            )
                            trace.append(
                                f"Tool 2 (build_dated_study_plan): Created {len(dated_tasks)} dated milestones"
                                + (" and saved to Supabase." if tasks_saved else " (ready in Progress).")
                            )
                            tool_result = [t.model_dump() for t in dated_tasks]
                        elif fn_name == "generate_career_assets":
                            resume_bullets, email_subject, email_body = _tool_generate_career_assets(
                                args.get("full_name", payload.full_name),
                                args.get("education", payload.education),
                                args.get("skills", payload.skills),
                                args.get("certificates", payload.uploaded_certificates),
                                args.get("target_career", payload.target_career),
                            )
                            trace.append(f"Tool 3 (generate_career_assets): Drafted {len(resume_bullets)} resume bullets & outreach email.")
                            tool_result = {"resume_bullets": resume_bullets, "subject": email_subject}
                        else:
                            tool_result = {"error": f"Unknown tool {fn_name}"}

                        messages.append(
                            {
                                "role": "tool",
                                "tool_call_id": tc["id"],
                                "content": json.dumps(tool_result),
                            }
                        )
        except Exception:
            pass

    # Ensure every action asset is populated even if LLM skipped a tool or fell back
    if not opportunities:
        opportunities = await _tool_fetch_live_opportunities(payload.target_career, payload.skills)
        trace.append(f"Fetched {len(opportunities)} live opportunities for {payload.target_career}.")
    if not dated_tasks:
        dated_tasks, tasks_saved = _tool_build_dated_study_plan(
            payload.target_career,
            payload.skill_gaps,
            user_id=user_id,
            save_to_db=payload.save_to_progress,
        )
        trace.append(f"Built {len(dated_tasks)} dated weekly milestones.")
    if not resume_bullets:
        resume_bullets, email_subject, email_body = _tool_generate_career_assets(
            payload.full_name,
            payload.education,
            payload.skills,
            payload.uploaded_certificates,
            payload.target_career,
        )
        trace.append("Generated tailored ATS resume bullets and cold outreach email.")

    if not summary:
        summary = (
            f"Done! I found {len(opportunities)} live opportunities for {payload.target_career}, "
            f"scheduled {len(dated_tasks)} dated milestones, and prepared your resume bullets and outreach email."
        )

    return AgentExecuteResponse(
        summary=summary,
        agent_trace=trace,
        opportunities=opportunities,
        dated_tasks=dated_tasks,
        tasks_saved_to_db=tasks_saved,
        resume_bullets=resume_bullets,
        cold_email_subject=email_subject,
        cold_email_body=email_body,
        ai_mode="groq_tool_agent" if ai_mode == "groq_tool_agent" else "smart_fallback",
    )
