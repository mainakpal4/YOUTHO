"""Offline accuracy benchmark for YOUTHO's Career Recommendation Engine."""

import argparse
import json
import os
from pathlib import Path

from dotenv import load_dotenv
from google import genai

from models import AssessmentInput
from recommender import recommend_careers


def evaluate(use_embeddings: bool, use_llm_rerank: bool) -> dict[str, float]:
    cases_path = Path(__file__).parent / "benchmark_cases.json"
    cases = json.loads(cases_path.read_text(encoding="utf-8"))

    load_dotenv()
    api_key = os.getenv("GEMINI_API_KEY", "").strip()
    client = genai.Client(api_key=api_key) if (api_key and (use_embeddings or use_llm_rerank)) else None

    top1_exact = 0
    top3_exact = 0
    top3_acceptable = 0
    mrr_sum = 0.0
    semantic_active_cases = 0
    misses: list[str] = []

    for case in cases:
        payload = AssessmentInput(**case["profile"])
        if use_llm_rerank:
            _, recs, _, sem_used = recommend_careers(payload, client=client, use_llm_rerank=True)
        else:
            from recommender import score_candidates

            ranked, sem_used = score_candidates(payload, client=client, use_embeddings=use_embeddings)
            recs = [
                type("Rec", (), {"title": r["career"]["title"], "match_score": r["hybrid_score"]})()
                for r in ranked[:3]
            ]
        if sem_used:
            semantic_active_cases += 1

        predicted = [r.title for r in recs]
        expected = case["expected_career"]
        acceptable = set(case.get("acceptable_careers", [expected]))

        if predicted and predicted[0] == expected:
            top1_exact += 1
        else:
            misses.append(f"{case['id']} (Top-1 miss): expected '{expected}', got {predicted}")

        if expected in predicted:
            top3_exact += 1
            rank = predicted.index(expected) + 1
            mrr_sum += 1.0 / rank

        if any(p in acceptable for p in predicted):
            top3_acceptable += 1

    total = len(cases)
    metrics = {
        "total_cases": total,
        "semantic_active_cases": semantic_active_cases,
        "top1_accuracy": round(top1_exact / total * 100, 1),
        "top3_hit_rate": round(top3_exact / total * 100, 1),
        "top3_acceptable_rate": round(top3_acceptable / total * 100, 1),
        "mrr": round(mrr_sum / total, 3),
    }
    print(f"\n=== Benchmark (embeddings={use_embeddings}, llm_rerank={use_llm_rerank}) ===")
    print(json.dumps(metrics, indent=2))
    if misses:
        print("Misses:")
        for m in misses:
            print(" -", m)
    return metrics


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--with-llm", action="store_true", help="Also run Gemini LLM reranking (slower due to API RPM)")
    args = parser.parse_args()

    evaluate(use_embeddings=False, use_llm_rerank=False)
    evaluate(use_embeddings=True, use_llm_rerank=False)
    if args.with_llm:
        evaluate(use_embeddings=True, use_llm_rerank=True)
