"""Hybrid Career Recommendation Engine: Weighted Taxonomy + Semantic Embeddings + Grounded Reranking."""

import json
import math
import os
from collections import Counter
from typing import Any

from google import genai
from google.genai import types
import httpx
from pydantic import BaseModel

from career_catalog import CAREER_CATALOG, CareerProfile, normalize_text_tokens
from models import AssessmentInput, CareerRecommendation, CourseSuggestion, RoadmapStep


class _RerankedPick(BaseModel):
    title: str
    match_score: int
    summary: str
    why_it_fits: str
    skill_gaps: list[str]
    roadmap_steps: list[RoadmapStep]


class _GeminiRerankOutput(BaseModel):
    analysis_summary: str
    picks: list[_RerankedPick]


# Cached career embeddings keyed by model name so catalog is embedded only once per process
_CAREER_EMBEDDINGS: dict[str, dict[str, list[float]]] = {}
_EMBEDDING_MODEL = "gemini-embedding-001"


def _char_word_ngrams(text: str) -> Counter[str]:
    """Build lightweight word + 3/4-char n-gram TF vector for zero-cost local semantic similarity."""
    cleaned = " ".join(text.lower().split())
    counts: Counter[str] = Counter()
    for word in cleaned.replace("/", " ").replace(",", " ").split():
        w = word.strip(".-_()[]")
        if len(w) > 1:
            counts[f"w:{w}"] += 2.0
    padded = f" {cleaned} "
    for n in (3, 4):
        for i in range(max(0, len(padded) - n + 1)):
            counts[f"c:{padded[i:i + n]}"] += 0.5
    return counts


def _counter_cosine(a: Counter[str], b: Counter[str]) -> float:
    if not a or not b:
        return 0.0
    shared = set(a.keys()).intersection(b.keys())
    dot = sum(a[k] * b[k] for k in shared)
    norm_a = math.sqrt(sum(v * v for v in a.values()))
    norm_b = math.sqrt(sum(v * v for v in b.values()))
    if norm_a == 0.0 or norm_b == 0.0:
        return 0.0
    return dot / (norm_a * norm_b)


_LOCAL_CAREER_VECTORS: dict[str, Counter[str]] = {
    c["title"]: _char_word_ngrams(
        f"{c['title']} {c['description']} {' '.join(c['core_skills'])} {' '.join(c['interests'])}"
    )
    for c in CAREER_CATALOG
}


def _cosine_similarity(a: list[float], b: list[float]) -> float:
    dot = sum(x * y for x, y in zip(a, b))
    norm_a = math.sqrt(sum(x * x for x in a))
    norm_b = math.sqrt(sum(y * y for y in b))
    if norm_a == 0.0 or norm_b == 0.0:
        return 0.0
    return dot / (norm_a * norm_b)


def _get_catalog_embeddings(client: genai.Client) -> dict[str, list[float]] | None:
    if _EMBEDDING_MODEL in _CAREER_EMBEDDINGS:
        return _CAREER_EMBEDDINGS[_EMBEDDING_MODEL]
    try:
        texts = [
            f"{c['title']}. {c['description']} Core skills: {', '.join(sorted(c['core_skills']))}. "
            f"Interests: {', '.join(sorted(c['interests']))}."
            for c in CAREER_CATALOG
        ]
        resp = client.models.embed_content(model=_EMBEDDING_MODEL, contents=texts)
        vectors: dict[str, list[float]] = {}
        for career, emb in zip(CAREER_CATALOG, resp.embeddings or []):
            if emb.values:
                vectors[career["title"]] = list(emb.values)
        if len(vectors) == len(CAREER_CATALOG):
            _CAREER_EMBEDDINGS[_EMBEDDING_MODEL] = vectors
            return vectors
    except Exception:
        return None
    return None


def _compute_taxonomy_score(career: CareerProfile, payload: AssessmentInput) -> tuple[float, list[str]]:
    skill_tokens = normalize_text_tokens([*payload.skills, *payload.uploaded_certificates])
    interest_tokens = normalize_text_tokens([*payload.interests, payload.goals, payload.work_preference])
    edu_tokens = normalize_text_tokens([payload.education, payload.field_of_study])

    core_hits = sorted(skill_tokens.intersection(career["core_skills"]))
    bonus_hits = sorted(skill_tokens.intersection(career["bonus_skills"]))
    interest_hits = sorted(interest_tokens.intersection(career["interests"]))
    # Also check if student's goals/interests directly mention a core skill
    goal_skill_hits = sorted(interest_tokens.intersection(career["core_skills"]))
    edu_hits = sorted(edu_tokens.intersection(career["degree_priors"]))

    raw = (
        42.0
        + min(34.0, len(core_hits) * 14.0)
        + min(10.0, len(bonus_hits) * 5.0)
        + min(18.0, len(interest_hits) * 7.5 + len(goal_skill_hits) * 7.0)
        + min(8.0, len(edu_hits) * 4.5)
    )
    score = max(40.0, min(96.0, raw))

    evidence: list[str] = []
    if core_hits:
        evidence.append(f"core skills ({', '.join(core_hits[:3])})")
    if interest_hits or goal_skill_hits:
        combined = list(dict.fromkeys([*goal_skill_hits, *interest_hits]))
        evidence.append(f"goals/interests ({', '.join(combined[:3])})")
    if edu_hits:
        evidence.append(f"education background ({', '.join(edu_hits[:2])})")
    return score, evidence


def score_candidates(
    payload: AssessmentInput,
    client: genai.Client | None = None,
    use_embeddings: bool = True,
) -> tuple[list[dict[str, Any]], bool]:
    """
    Score all 12 careers using weighted taxonomy signals + optional Gemini semantic embeddings.
    Returns ranked candidate dicts and whether semantic embeddings were used.
    """
    student_embed: list[float] | None = None
    catalog_embeds: dict[str, list[float]] | None = None

    if client is not None and use_embeddings:
        catalog_embeds = _get_catalog_embeddings(client)
        if catalog_embeds is not None:
            try:
                profile_text = (
                    f"Education: {payload.education} {payload.field_of_study}. "
                    f"Skills: {', '.join(payload.skills)}. "
                    f"Interests: {', '.join(payload.interests)}. "
                    f"Goals: {payload.goals}. "
                    f"Certificates: {', '.join(payload.uploaded_certificates)}."
                )
                emb_resp = client.models.embed_content(model=_EMBEDDING_MODEL, contents=profile_text)
                if emb_resp.embeddings and emb_resp.embeddings[0].values:
                    student_embed = list(emb_resp.embeddings[0].values)
            except Exception:
                student_embed = None

    semantic_used = student_embed is not None and catalog_embeds is not None
    profile_text = (
        f"{payload.education} {payload.field_of_study} "
        f"{' '.join(payload.skills)} {' '.join(payload.interests)} "
        f"{payload.goals} {' '.join(payload.uploaded_certificates)}"
    )
    local_vec = _char_word_ngrams(profile_text)
    ranked: list[dict[str, Any]] = []

    for career in CAREER_CATALOG:
        tax_score, evidence = _compute_taxonomy_score(career, payload)
        local_cos = _counter_cosine(local_vec, _LOCAL_CAREER_VECTORS[career["title"]])
        local_sem_score = max(40.0, min(96.0, 40.0 + (local_cos / 0.35) * 56.0))

        if semantic_used and student_embed is not None and catalog_embeds is not None:
            cos = _cosine_similarity(student_embed, catalog_embeds[career["title"]])
            sem_score = max(40.0, min(96.0, 40.0 + ((cos - 0.45) / 0.35) * 56.0))
            hybrid_score = round(0.58 * tax_score + 0.27 * sem_score + 0.15 * local_sem_score)
        else:
            sem_score = round(local_sem_score, 1)
            hybrid_score = round(0.78 * tax_score + 0.22 * local_sem_score)

        ranked.append(
            {
                "career": career,
                "hybrid_score": int(max(45, min(97, hybrid_score))),
                "taxonomy_score": round(tax_score, 1),
                "semantic_score": round(sem_score, 1),
                "evidence": evidence,
            }
        )

    ranked.sort(key=lambda item: (item["hybrid_score"], item["taxonomy_score"]), reverse=True)
    return ranked, semantic_used


def _build_recommendation_from_catalog(item: dict[str, Any], payload: AssessmentInput) -> CareerRecommendation:
    career: CareerProfile = item["career"]
    evidence = item["evidence"]
    why = (
        f"Matches your {', '.join(evidence)}."
        if evidence
        else f"Strong growth option building on your {payload.education} background."
    )
    return CareerRecommendation(
        title=career["title"],
        match_score=item["hybrid_score"],
        summary=career["summary"],
        why_it_fits=why,
        skill_gaps=career["skill_gaps"],
        roadmap_steps=[RoadmapStep(**s) for s in career["roadmap"]],
        recommended_courses=[CourseSuggestion(**c) for c in career["courses"]],
        linkedin_search_query=f"{career['title']} {payload.field_of_study or payload.education}".strip(),
    )


def recommend_careers(
    payload: AssessmentInput,
    client: genai.Client | None = None,
    use_llm_rerank: bool = True,
) -> tuple[str, list[CareerRecommendation], str, bool]:
    """
    Produce top-3 grounded career recommendations.
    Returns: (analysis_summary, recommendations, ai_mode, semantic_used)
    """
    ranked, semantic_used = score_candidates(payload, client=client, use_embeddings=True)
    top_candidates = ranked[:5]
    catalog_by_title: dict[str, CareerProfile] = {c["title"]: c for c in CAREER_CATALOG}

    if client is not None and use_llm_rerank:
        try:
            candidate_briefs = [
                {
                    "title": item["career"]["title"],
                    "hybrid_score": item["hybrid_score"],
                    "matched_evidence": item["evidence"],
                    "description": item["career"]["description"],
                    "default_skill_gaps": item["career"]["skill_gaps"],
                }
                for item in top_candidates
            ]
            target_lang = payload.language or "English"
            prompt = (
                "You are YOUTHO's Career Recommendation Reranker.\n"
                "Pick the TOP 3 best-fitting careers from the 5 grounded candidate careers below.\n"
                "Rules for maximum accuracy:\n"
                "1. Only choose exact 'title' values from the candidates list.\n"
                "2. Respect the student's explicit career goals (if they want to pivot, rank their target higher).\n"
                "3. Keep each match_score realistic and calibrated (within +-8 of its hybrid_score).\n"
                "4. Only cite skills/background the student actually has—never invent skills.\n"
                f"5. Write analysis_summary, summary, why_it_fits, skill_gaps, and roadmap_steps titles in {target_lang} "
                "using simple, friendly everyday language.\n\n"
                f"Student Profile:\n{json.dumps(payload.model_dump(), indent=2)}\n\n"
                f"Top 5 Grounded Candidates:\n{json.dumps(candidate_briefs, indent=2)}"
            )
            resp = client.models.generate_content(
                model="gemini-2.5-flash",
                contents=prompt,
                config=types.GenerateContentConfig(
                    response_mime_type="application/json",
                    response_schema=_GeminiRerankOutput,
                    temperature=0.2,
                ),
            )
            parsed = _GeminiRerankOutput.model_validate_json(resp.text)
            recs: list[CareerRecommendation] = []
            for pick in parsed.picks:
                matched_career = catalog_by_title.get(pick.title)
                if matched_career is None:
                    continue
                recs.append(
                    CareerRecommendation(
                        title=matched_career["title"],
                        match_score=max(45, min(98, pick.match_score)),
                        summary=pick.summary,
                        why_it_fits=pick.why_it_fits,
                        skill_gaps=pick.skill_gaps[:4],
                        roadmap_steps=pick.roadmap_steps[:4],
                        recommended_courses=[CourseSuggestion(**c) for c in matched_career["courses"]],
                        linkedin_search_query=f"{matched_career['title']} {payload.field_of_study or payload.education}".strip(),
                    )
                )
            if len(recs) >= 3:
                return parsed.analysis_summary, recs[:3], "gemini_agentic", semantic_used
        except Exception:
            pass

    # Optional free Groq LLM reranker backup when Gemini is unavailable/rate-limited
    groq_key = os.getenv("GROQ_API_KEY", "").strip()
    if groq_key and use_llm_rerank:
        try:
            candidate_briefs = [
                {
                    "title": item["career"]["title"],
                    "hybrid_score": item["hybrid_score"],
                    "matched_evidence": item["evidence"],
                    "description": item["career"]["description"],
                }
                for item in top_candidates
            ]
            target_lang = payload.language or "English"
            groq_resp = httpx.post(
                "https://api.groq.com/openai/v1/chat/completions",
                headers={"Authorization": f"Bearer {groq_key}", "Content-Type": "application/json"},
                json={
                    "model": "openai/gpt-oss-120b",
                    "temperature": 0.2,
                    "response_format": {"type": "json_object"},
                    "messages": [
                        {
                            "role": "system",
                            "content": (
                                "Return valid JSON ONLY with keys: analysis_summary (string) and picks (array of 3 objects with "
                                "title, match_score (int), summary, why_it_fits, skill_gaps (list of strings), "
                                "roadmap_steps (list of {title, category, timeframe} where category is one of "
                                "'skill', 'project', 'networking', 'certification')). "
                                f"Pick only exact title values from candidates. Write text values in {target_lang}."
                            ),
                        },
                        {
                            "role": "user",
                            "content": json.dumps({"student": payload.model_dump(), "candidates": candidate_briefs}),
                        },
                    ],
                },
                timeout=15.0,
            )
            groq_resp.raise_for_status()
            content = groq_resp.json()["choices"][0]["message"]["content"]
            parsed = _GeminiRerankOutput.model_validate_json(content)
            recs = []
            for pick in parsed.picks:
                matched_career = catalog_by_title.get(pick.title)
                if matched_career is None:
                    continue
                recs.append(
                    CareerRecommendation(
                        title=matched_career["title"],
                        match_score=max(45, min(98, pick.match_score)),
                        summary=pick.summary,
                        why_it_fits=pick.why_it_fits,
                        skill_gaps=pick.skill_gaps[:4],
                        roadmap_steps=pick.roadmap_steps[:4],
                        recommended_courses=[CourseSuggestion(**c) for c in matched_career["courses"]],
                        linkedin_search_query=f"{matched_career['title']} {payload.field_of_study or payload.education}".strip(),
                    )
                )
            if len(recs) >= 3:
                return parsed.analysis_summary, recs[:3], "gemini_agentic", semantic_used
        except Exception:
            pass

    fallback_recs = [_build_recommendation_from_catalog(item, payload) for item in top_candidates[:3]]
    summary = (
        f"Based on your {payload.education} background"
        + (f" and skills in {', '.join(payload.skills[:3])}" if payload.skills else "")
        + f", your strongest match is {fallback_recs[0].title}."
    )
    return summary, fallback_recs, "smart_fallback", semantic_used
