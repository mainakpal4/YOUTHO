"use client";

import { FormEvent, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, Bot, CheckCircle2, Compass, Loader2, Sparkles, Users } from "lucide-react";
import { runCareerAssessment } from "@/lib/api";
import { getSupabase } from "@/lib/supabase";
import { AssessmentResponse, CareerRecommendation, DocumentItem, RoadmapTaskItem } from "@/lib/types";

function splitCommaList(value: string): string[] {
  return value
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
}

export default function AssessmentPage() {
  const [fullName, setFullName] = useState("");
  const [education, setEducation] = useState("B.Tech Computer Science (3rd Year)");
  const [fieldOfStudy, setFieldOfStudy] = useState("Computer Science & Engineering");
  const [skillsText, setSkillsText] = useState("Python, HTML, CSS, SQL");
  const [interestsText, setInterestsText] = useState("AI Agents, Career Tech, Web Apps");
  const [experienceLevel, setExperienceLevel] = useState("Beginner");
  const [workPreference, setWorkPreference] = useState("Building software & AI products");
  const [goals, setGoals] = useState("Land a high-growth tech internship and connect with industry mentors.");
  const [certNames, setCertNames] = useState<string[]>([]);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<AssessmentResponse | null>(null);
  const [adoptedCareer, setAdoptedCareer] = useState<string | null>(null);

  useEffect(() => {
    const saved = localStorage.getItem("youtho_latest_assessment");
    if (saved) {
      try {
        setResult(JSON.parse(saved));
      } catch {
        // ignore invalid cache
      }
    }

    const localDocs = localStorage.getItem("youtho_documents");
    if (localDocs) {
      try {
        const parsed: DocumentItem[] = JSON.parse(localDocs);
        setCertNames(parsed.map((d) => d.title));
      } catch {
        // ignore
      }
    }

    const supabase = getSupabase();
    if (supabase) {
      supabase.auth.getUser().then(async ({ data }) => {
        const user = data.user;
        if (!user) return;
        const metaName = (user.user_metadata?.full_name as string) || "";
        if (metaName) setFullName(metaName);

        const { data: docs } = await supabase
          .from("documents")
          .select("title")
          .eq("user_id", user.id);
        if (docs && docs.length > 0) {
          setCertNames(docs.map((d) => d.title));
        }
      });
    }
  }, []);

  async function handleAnalyze(e: FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);

    const payload = {
      full_name: fullName || "Student",
      education,
      field_of_study: fieldOfStudy,
      skills: splitCommaList(skillsText),
      interests: splitCommaList(interestsText),
      experience_level: experienceLevel,
      work_preference: workPreference,
      goals,
      uploaded_certificates: certNames,
    };

    try {
      const response = await runCareerAssessment(payload);
      setResult(response);
      localStorage.setItem("youtho_latest_assessment", JSON.stringify(response));
      localStorage.setItem("youtho_profile", JSON.stringify(payload));

      const supabase = getSupabase();
      if (supabase) {
        const { data: authData } = await supabase.auth.getUser();
        if (authData.user) {
          const topCareer = response.recommendations[0]?.title || "";
          await supabase.from("profiles").upsert({
            id: authData.user.id,
            email: authData.user.email,
            full_name: payload.full_name,
            education: payload.education,
            field_of_study: payload.field_of_study,
            skills: payload.skills,
            interests: payload.interests,
            target_career: topCareer,
            bio: payload.goals,
            updated_at: new Date().toISOString(),
          });

          await supabase.from("assessments").insert({
            user_id: authData.user.id,
            input_payload: payload,
            recommendations: response.recommendations,
            selected_career: topCareer,
          });
        }
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? `${err.message}. Make sure the FastAPI backend is running on port 8000.`
          : "Failed to run assessment."
      );
    } finally {
      setLoading(false);
    }
  }

  async function adoptRoadmap(career: CareerRecommendation) {
    const newTasks: RoadmapTaskItem[] = career.roadmap_steps.map((step, idx) => ({
      id: `${Date.now()}-${idx}`,
      career_title: career.title,
      title: `${step.title} (${step.timeframe})`,
      category: step.category,
      completed: false,
    }));

    localStorage.setItem("youtho_roadmap_tasks", JSON.stringify(newTasks));
    setAdoptedCareer(career.title);

    const supabase = getSupabase();
    if (supabase) {
      const { data: authData } = await supabase.auth.getUser();
      if (authData.user) {
        await supabase.from("roadmap_tasks").insert(
          career.roadmap_steps.map((step) => ({
            user_id: authData.user!.id,
            career_title: career.title,
            title: `${step.title} (${step.timeframe})`,
            category: step.category,
            completed: false,
          }))
        );
        await supabase
          .from("profiles")
          .update({ target_career: career.title })
          .eq("id", authData.user.id);
      }
    }
  }

  return (
    <div className="space-y-8">
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-bold text-white md:text-3xl">
          <Compass className="h-7 w-7 text-emerald-400" />
          AI Career Assessment
        </h1>
        <p className="mt-1 text-sm text-slate-400">
          Tell YOUTHO about your background. Our Agentic AI analyzes optimal career paths, matches similar peers, and
          discovers LinkedIn professionals you can learn from.
        </p>
      </div>

      <form
        onSubmit={handleAnalyze}
        className="grid gap-5 rounded-2xl border border-slate-800 bg-[#101714] p-6 md:grid-cols-2"
      >
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-300">Your Name</label>
          <input
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            placeholder="e.g. Mainak Pal"
            className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white outline-none focus:border-emerald-500"
          />
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-slate-300">Current Education / Year</label>
          <input
            required
            value={education}
            onChange={(e) => setEducation(e.target.value)}
            className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white outline-none focus:border-emerald-500"
          />
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-slate-300">Field / Stream</label>
          <input
            value={fieldOfStudy}
            onChange={(e) => setFieldOfStudy(e.target.value)}
            className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white outline-none focus:border-emerald-500"
          />
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-slate-300">Experience Level</label>
          <select
            value={experienceLevel}
            onChange={(e) => setExperienceLevel(e.target.value)}
            className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white outline-none focus:border-emerald-500"
          >
            <option>Beginner</option>
            <option>Intermediate</option>
            <option>Advanced</option>
          </select>
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-slate-300">Current Skills (comma-separated)</label>
          <input
            value={skillsText}
            onChange={(e) => setSkillsText(e.target.value)}
            placeholder="Python, React, SQL, Figma..."
            className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white outline-none focus:border-emerald-500"
          />
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-slate-300">Interests (comma-separated)</label>
          <input
            value={interestsText}
            onChange={(e) => setInterestsText(e.target.value)}
            placeholder="AI, Product Design, FinTech..."
            className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white outline-none focus:border-emerald-500"
          />
        </div>

        <div className="md:col-span-2">
          <label className="mb-1 block text-xs font-medium text-slate-300">Work Preference & Career Goals</label>
          <textarea
            rows={2}
            value={goals}
            onChange={(e) => setGoals(e.target.value)}
            className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white outline-none focus:border-emerald-500"
          />
          {certNames.length > 0 && (
            <p className="mt-2 text-xs text-emerald-300">
              Including {certNames.length} document(s) from your Document Bank: {certNames.join(", ")}
            </p>
          )}
        </div>

        {error && (
          <div className="rounded-xl border border-red-800 bg-red-950/40 p-3 text-xs text-red-300 md:col-span-2">
            {error}
          </div>
        )}

        <div className="flex items-center justify-between md:col-span-2">
          <span className="text-xs text-slate-400">
            Uses Gemini Agentic AI when configured (or built-in career matcher).
          </span>
          <button
            type="submit"
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-6 py-2.5 text-sm font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-50"
          >
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
            {loading ? "Running AI Agent..." : "Analyze Career & Match Network"}
          </button>
        </div>
      </form>

      {result && (
        <div className="space-y-6">
          <div className="rounded-2xl border border-emerald-800/60 bg-emerald-950/20 p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-emerald-300">
                <Bot className="h-5 w-5" />
                <span className="font-semibold">Agentic Analysis Summary</span>
              </div>
              <span className="rounded-full border border-emerald-700/60 bg-emerald-500/10 px-2.5 py-0.5 text-xs text-emerald-300">
                {result.ai_mode === "gemini_agentic" ? "Gemini 2.5 Agentic" : "Smart Fallback Engine"}
              </span>
            </div>
            <p className="mt-2 text-sm text-slate-200">{result.analysis_summary}</p>
            <ul className="mt-3 space-y-1 text-xs text-slate-400">
              {result.agent_steps.map((step) => (
                <li key={step} className="flex items-center gap-1.5">
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                  {step}
                </li>
              ))}
            </ul>
          </div>

          <div className="grid gap-5 lg:grid-cols-3">
            {result.recommendations.map((rec, idx) => (
              <div
                key={rec.title}
                className="flex flex-col justify-between rounded-2xl border border-slate-800 bg-[#101714] p-5"
              >
                <div>
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold uppercase text-emerald-400">Option #{idx + 1}</span>
                    <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-xs font-bold text-emerald-300">
                      {rec.match_score}% Match
                    </span>
                  </div>
                  <h2 className="mt-2 text-lg font-bold text-white">{rec.title}</h2>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-300">{rec.summary}</p>
                  <p className="mt-2 text-xs text-emerald-300/90">{rec.why_it_fits}</p>

                  <div className="mt-4">
                    <div className="text-xs font-semibold text-slate-300">Key Skill Gaps</div>
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      {rec.skill_gaps.map((gap) => (
                        <span key={gap} className="rounded-md bg-slate-800 px-2 py-0.5 text-[11px] text-slate-300">
                          {gap}
                        </span>
                      ))}
                    </div>
                  </div>

                  <div className="mt-4">
                    <div className="text-xs font-semibold text-slate-300">Personalized Roadmap</div>
                    <ul className="mt-1.5 space-y-1.5 text-xs text-slate-400">
                      {rec.roadmap_steps.map((step) => (
                        <li key={step.title} className="rounded-lg bg-slate-900/70 p-2">
                          <span className="font-medium text-slate-200">{step.title}</span>
                          <span className="ml-1.5 text-[11px] text-emerald-400">({step.timeframe})</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => adoptRoadmap(rec)}
                  className="mt-5 w-full rounded-xl border border-emerald-600/60 bg-emerald-500/10 py-2 text-xs font-semibold text-emerald-300 hover:bg-emerald-500 hover:text-slate-950"
                >
                  {adoptedCareer === rec.title ? "Saved to Progress Dashboard ✓" : "Adopt This Roadmap"}
                </button>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-800 bg-[#101714] p-5">
            <div className="flex items-center gap-3">
              <Users className="h-6 w-6 text-emerald-400" />
              <div>
                <div className="text-sm font-semibold text-white">
                  Found {result.peers.length} matching peers & {result.mentors.length} mentor profiles
                </div>
                <div className="text-xs text-slate-400">
                  View their backgrounds, LinkedIn links, and AI-drafted outreach messages.
                </div>
              </div>
            </div>
            <Link
              href="/network"
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-emerald-400"
            >
              Open Peers & Mentors
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
