"use client";

import { FormEvent, useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Briefcase,
  Check,
  CheckCircle2,
  Compass,
  Copy,
  ExternalLink,
  FileCheck,
  Loader2,
  Mail,
  Plus,
  Sparkles,
  ThumbsDown,
  ThumbsUp,
  UploadCloud,
  Users,
  Zap,
} from "lucide-react";
import { extractSkillsFromPdf, runAgentActions, runCareerAssessment, submitRecommendationFeedback } from "@/lib/api";
import { useLanguage } from "@/lib/language";
import { getSupabase } from "@/lib/supabase";
import {
  AgentExecuteResponse,
  AssessmentResponse,
  CareerRecommendation,
  DocumentItem,
  RoadmapTaskItem,
} from "@/lib/types";

const PRESET_SKILLS = [
  "Python",
  "Excel / Sheets",
  "HTML & CSS",
  "JavaScript",
  "SQL",
  "Figma / Design",
  "Communication",
  "Writing",
  "Problem Solving",
  "Public Speaking",
];

const PRESET_INTERESTS = [
  "Building Apps & Websites",
  "AI & Smart Tools",
  "Data & Numbers",
  "UI/UX Design",
  "Business & Startups",
  "Marketing & Content",
  "Teaching & Mentoring",
];

const EDUCATION_OPTIONS = [
  "School / High School (11th–12th)",
  "College 1st–2nd Year",
  "College 3rd–4th Year (B.Tech / B.Sc / B.Com / BA / BBA)",
  "Recent Graduate / Looking for First Job",
  "Working Professional Switching Careers",
];

export default function AssessmentPage() {
  const { language } = useLanguage();
  const [wizardStep, setWizardStep] = useState<1 | 2 | 3>(1);

  const [fullName, setFullName] = useState("");
  const [education, setEducation] = useState(EDUCATION_OPTIONS[2]);
  const [fieldOfStudy, setFieldOfStudy] = useState("");
  const [experienceLevel, setExperienceLevel] = useState("Beginner");

  const [selectedSkills, setSelectedSkills] = useState<string[]>(["Python", "Communication"]);
  const [customSkill, setCustomSkill] = useState("");
  const [selectedInterests, setSelectedInterests] = useState<string[]>(["AI & Smart Tools", "Building Apps & Websites"]);
  const [customInterest, setCustomInterest] = useState("");

  const [workPreference, setWorkPreference] = useState("Building helpful products");
  const [goals, setGoals] = useState("Find the right career path and get my first internship or job.");
  const [certNames, setCertNames] = useState<string[]>([]);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<AssessmentResponse | null>(null);
  const [adoptedCareer, setAdoptedCareer] = useState<string | null>(null);
  const [pdfStatus, setPdfStatus] = useState<string | null>(null);
  const [feedbackGiven, setFeedbackGiven] = useState<1 | -1 | null>(null);
  const [agentLoadingCareer, setAgentLoadingCareer] = useState<string | null>(null);
  const [agentResult, setAgentResult] = useState<AgentExecuteResponse | null>(null);
  const [copiedAsset, setCopiedAsset] = useState<"bullets" | "email" | null>(null);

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

        const { data: docs } = await supabase.from("documents").select("title").eq("user_id", user.id);
        if (docs && docs.length > 0) {
          setCertNames(docs.map((d) => d.title));
        }
      });
    }
  }, []);

  function toggleChip(value: string, list: string[], setter: (next: string[]) => void) {
    if (list.includes(value)) {
      setter(list.filter((item) => item !== value));
    } else {
      setter([...list, value]);
    }
  }

  function addCustomItem(value: string, clear: () => void, list: string[], setter: (next: string[]) => void) {
    const cleaned = value.trim();
    if (!cleaned) return;
    if (!list.includes(cleaned)) setter([...list, cleaned]);
    clear();
  }

  async function handlePdfUpload(file: File | undefined) {
    if (!file) return;
    setPdfStatus("Reading skills from PDF...");
    try {
      const data = await extractSkillsFromPdf(file);
      if (data.detected_skills.length > 0) {
        const merged = Array.from(new Set([...selectedSkills, ...data.detected_skills]));
        setSelectedSkills(merged);
        setPdfStatus(`Added ${data.detected_skills.length} skill(s) from ${data.file_name}`);
      } else {
        setPdfStatus(`Read ${data.file_name}, no new keywords matched—tap skills below.`);
      }
    } catch (err) {
      setPdfStatus(err instanceof Error ? err.message : "Could not read PDF.");
    }
  }

  async function handleFeedback(rating: 1 | -1) {
    if (!result) return;
    setFeedbackGiven(rating);
    try {
      await submitRecommendationFeedback({
        selected_career: adoptedCareer || result.recommendations[0]?.title || "",
        top_recommendations: result.recommendations.map((r) => r.title),
        rating,
        chosen_rank: adoptedCareer
          ? result.recommendations.findIndex((r) => r.title === adoptedCareer) + 1
          : 1,
      });
    } catch {
      // keep UI responsive even offline
    }
  }

  async function handleRunActionAgent(career: CareerRecommendation) {
    setAgentLoadingCareer(career.title);
    try {
      const resp = await runAgentActions({
        full_name: fullName.trim() || "Friend",
        education,
        skills: selectedSkills,
        uploaded_certificates: certNames,
        target_career: career.title,
        skill_gaps: career.skill_gaps,
        language: language.aiName,
        save_to_progress: true,
      });
      setAgentResult(resp);
      setAdoptedCareer(career.title);

      const tasksForProgress: RoadmapTaskItem[] = resp.dated_tasks.map((t, idx) => ({
        id: `${Date.now()}-agent-${idx}`,
        career_title: career.title,
        title: t.title,
        category: t.category,
        completed: false,
      }));
      localStorage.setItem("youtho_roadmap_tasks", JSON.stringify(tasksForProgress));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not run AI action plan.");
    } finally {
      setAgentLoadingCareer(null);
    }
  }

  function copyAsset(kind: "bullets" | "email", text: string) {
    navigator.clipboard.writeText(text);
    setCopiedAsset(kind);
    setTimeout(() => setCopiedAsset(null), 1500);
  }

  async function handleAnalyze(e: FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);

    const payload = {
      full_name: fullName.trim() || "Friend",
      education,
      field_of_study: fieldOfStudy.trim() || education,
      skills: selectedSkills,
      interests: selectedInterests,
      experience_level: experienceLevel,
      work_preference: workPreference,
      goals,
      uploaded_certificates: certNames,
      language: language.aiName,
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
          ? err.message
          : "Could not finish your career check. Please check that the backend is running."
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
        await supabase.from("profiles").update({ target_career: career.title }).eq("id", authData.user.id);
      }
    }
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2.5 text-2xl font-bold text-slate-900 md:text-3xl">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
              <Compass className="h-6 w-6" />
            </span>
            Career Finder
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Answer 3 quick steps in plain language. Results will appear in <strong>{language.label}</strong>.
          </p>
        </div>

        <div className="flex items-center gap-2 rounded-2xl border border-emerald-200 bg-white p-1.5 shadow-sm">
          {[1, 2, 3].map((step) => (
            <button
              key={step}
              type="button"
              onClick={() => setWizardStep(step as 1 | 2 | 3)}
              className={`rounded-xl px-3.5 py-1.5 text-xs font-bold transition ${
                wizardStep === step
                  ? "bg-gradient-to-r from-emerald-500 to-lime-400 text-slate-950"
                  : "text-slate-500 hover:bg-amber-50"
              }`}
            >
              Step {step}
            </button>
          ))}
        </div>
      </div>

      <form onSubmit={handleAnalyze} className="rounded-3xl border border-emerald-200 bg-white p-6 shadow-sm md:p-8">
        {wizardStep === 1 && (
          <div className="space-y-5">
            <div>
              <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-bold text-amber-900">
                Step 1 of 3 • About You
              </span>
              <h2 className="mt-2 text-xl font-bold text-slate-900">What are you studying or doing right now?</h2>
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Your First Name</label>
                <input
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="e.g. Mainak"
                  className="w-full rounded-xl border border-emerald-200 bg-emerald-50/30 px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-emerald-500 focus:bg-white"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Where are you right now?</label>
                <select
                  value={education}
                  onChange={(e) => setEducation(e.target.value)}
                  className="w-full rounded-xl border border-emerald-200 bg-emerald-50/30 px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-emerald-500 focus:bg-white"
                >
                  {EDUCATION_OPTIONS.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Subject / Stream (optional)
                </label>
                <input
                  value={fieldOfStudy}
                  onChange={(e) => setFieldOfStudy(e.target.value)}
                  placeholder="e.g. Computer Science, Commerce, Arts, Biology..."
                  className="w-full rounded-xl border border-emerald-200 bg-emerald-50/30 px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-emerald-500 focus:bg-white"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Current Experience Level</label>
                <select
                  value={experienceLevel}
                  onChange={(e) => setExperienceLevel(e.target.value)}
                  className="w-full rounded-xl border border-emerald-200 bg-emerald-50/30 px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-emerald-500 focus:bg-white"
                >
                  <option value="Beginner">Just starting out (Beginner)</option>
                  <option value="Intermediate">Done a few projects/courses (Intermediate)</option>
                  <option value="Advanced">Done internships or real work (Advanced)</option>
                </select>
              </div>
            </div>

            <div className="flex justify-end pt-2">
              <button
                type="button"
                onClick={() => setWizardStep(2)}
                className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-emerald-500 to-lime-400 px-6 py-2.5 text-sm font-bold text-slate-950 shadow-sm hover:from-emerald-400 hover:to-amber-300"
              >
                Next: Pick Skills & Interests
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}

        {wizardStep === 2 && (
          <div className="space-y-6">
            <div>
              <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-bold text-amber-900">
                Step 2 of 3 • Tap What Fits You
              </span>
              <h2 className="mt-2 text-xl font-bold text-slate-900">Tap the skills and topics you know or enjoy</h2>
            </div>

            <div>
              <label className="mb-2 block text-xs font-bold uppercase tracking-wide text-slate-600">
                Skills you have (or started learning)
              </label>
              <div className="mb-3 flex flex-wrap items-center gap-3 rounded-xl border border-emerald-100 bg-emerald-50/50 px-3.5 py-2.5">
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-white px-3 py-1.5 text-xs font-bold text-emerald-800 shadow-sm ring-1 ring-emerald-200 hover:bg-amber-50">
                  <UploadCloud className="h-3.5 w-3.5" />
                  Auto-fill from Resume / Certificate PDF
                  <input
                    type="file"
                    accept=".pdf"
                    className="hidden"
                    onChange={(e) => handlePdfUpload(e.target.files?.[0])}
                  />
                </label>
                <span className="text-xs text-slate-600">
                  {pdfStatus || "Optional: upload a PDF to detect your skills automatically."}
                </span>
              </div>
              <div className="flex flex-wrap gap-2">
                {[...new Set([...PRESET_SKILLS, ...selectedSkills])].map((skill) => {
                  const active = selectedSkills.includes(skill);
                  return (
                    <button
                      key={skill}
                      type="button"
                      onClick={() => toggleChip(skill, selectedSkills, setSelectedSkills)}
                      className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                        active
                          ? "bg-emerald-500 text-slate-950 shadow-sm"
                          : "border border-emerald-200 bg-emerald-50/50 text-slate-700 hover:bg-amber-50"
                      }`}
                    >
                      {active ? "✓ " : "+ "}
                      {skill}
                    </button>
                  );
                })}
              </div>
              <div className="mt-3 flex max-w-sm gap-2">
                <input
                  value={customSkill}
                  onChange={(e) => setCustomSkill(e.target.value)}
                  placeholder="Add another skill..."
                  className="flex-1 rounded-xl border border-emerald-200 bg-emerald-50/30 px-3 py-1.5 text-xs text-slate-900 outline-none focus:border-emerald-500 focus:bg-white"
                />
                <button
                  type="button"
                  onClick={() => addCustomItem(customSkill, () => setCustomSkill(""), selectedSkills, setSelectedSkills)}
                  className="inline-flex items-center gap-1 rounded-xl border border-emerald-300 bg-white px-3 py-1.5 text-xs font-bold text-emerald-800 hover:bg-emerald-50"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add
                </button>
              </div>
            </div>

            <div>
              <label className="mb-2 block text-xs font-bold uppercase tracking-wide text-slate-600">
                What kind of work sounds exciting?
              </label>
              <div className="flex flex-wrap gap-2">
                {[...new Set([...PRESET_INTERESTS, ...selectedInterests])].map((interest) => {
                  const active = selectedInterests.includes(interest);
                  return (
                    <button
                      key={interest}
                      type="button"
                      onClick={() => toggleChip(interest, selectedInterests, setSelectedInterests)}
                      className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                        active
                          ? "bg-amber-300 text-slate-950 shadow-sm"
                          : "border border-amber-200 bg-amber-50/50 text-slate-700 hover:bg-amber-100/70"
                      }`}
                    >
                      {active ? "✓ " : "+ "}
                      {interest}
                    </button>
                  );
                })}
              </div>
              <div className="mt-3 flex max-w-sm gap-2">
                <input
                  value={customInterest}
                  onChange={(e) => setCustomInterest(e.target.value)}
                  placeholder="Add another interest..."
                  className="flex-1 rounded-xl border border-emerald-200 bg-emerald-50/30 px-3 py-1.5 text-xs text-slate-900 outline-none focus:border-emerald-500 focus:bg-white"
                />
                <button
                  type="button"
                  onClick={() =>
                    addCustomItem(customInterest, () => setCustomInterest(""), selectedInterests, setSelectedInterests)
                  }
                  className="inline-flex items-center gap-1 rounded-xl border border-emerald-300 bg-white px-3 py-1.5 text-xs font-bold text-emerald-800 hover:bg-emerald-50"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between pt-2">
              <button
                type="button"
                onClick={() => setWizardStep(1)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-emerald-50"
              >
                <ArrowLeft className="h-4 w-4" />
                Back
              </button>
              <button
                type="button"
                onClick={() => setWizardStep(3)}
                className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-emerald-500 to-lime-400 px-6 py-2.5 text-sm font-bold text-slate-950 shadow-sm hover:from-emerald-400 hover:to-amber-300"
              >
                Next: Your Goal
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}

        {wizardStep === 3 && (
          <div className="space-y-5">
            <div>
              <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-bold text-amber-900">
                Step 3 of 3 • Final Step
              </span>
              <h2 className="mt-2 text-xl font-bold text-slate-900">What would you like to achieve?</h2>
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Preferred Work Style</label>
                <select
                  value={workPreference}
                  onChange={(e) => setWorkPreference(e.target.value)}
                  className="w-full rounded-xl border border-emerald-200 bg-emerald-50/30 px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-emerald-500 focus:bg-white"
                >
                  <option>Remote / Work from home</option>
                  <option>Office / Team collaboration</option>
                  <option>Hybrid (Mix of both)</option>
                  <option>Freelancing / Part-time while studying</option>
                </select>
              </div>

              <div className="flex flex-col justify-end">
                <div className="rounded-xl border border-emerald-100 bg-emerald-50/60 px-3.5 py-2.5 text-xs text-slate-700">
                  {certNames.length > 0
                    ? `✓ Using ${certNames.length} saved document(s): ${certNames.join(", ")}`
                    : "Tip: Upload certificates later in My Documents to boost your score."}
                </div>
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Your Goal (in your own words)</label>
              <textarea
                rows={2}
                value={goals}
                onChange={(e) => setGoals(e.target.value)}
                placeholder="e.g. I want a stable tech job or internship within 6 months and someone to guide me..."
                className="w-full rounded-xl border border-emerald-200 bg-emerald-50/30 px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-emerald-500 focus:bg-white"
              />
            </div>

            {error && (
              <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700">{error}</div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
              <button
                type="button"
                onClick={() => setWizardStep(2)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-emerald-50"
              >
                <ArrowLeft className="h-4 w-4" />
                Back
              </button>
              <button
                type="submit"
                disabled={loading}
                className="inline-flex items-center gap-2 rounded-2xl bg-gradient-to-r from-emerald-500 to-lime-400 px-7 py-3 text-sm font-bold text-slate-950 shadow-md hover:from-emerald-400 hover:to-amber-300 disabled:opacity-50"
              >
                {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
                {loading ? "Finding your best careers..." : "Show My Best Careers & Mentors"}
              </button>
            </div>
          </div>
        )}
      </form>

      {result && (
        <div className="space-y-6">
          <div className="rounded-3xl border border-emerald-200 bg-gradient-to-r from-emerald-50 via-white to-amber-50 p-6 shadow-sm">
            <h2 className="text-lg font-bold text-emerald-900">Your Personal Career Summary</h2>
            <p className="mt-1.5 text-sm text-slate-700">{result.analysis_summary}</p>
            <ul className="mt-3 space-y-1 text-xs text-slate-600">
              {result.agent_steps.map((step) => (
                <li key={step} className="flex items-center gap-1.5">
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                  {step}
                </li>
              ))}
            </ul>
          </div>

          <div className="grid gap-5 lg:grid-cols-3">
            {result.recommendations.map((rec, idx) => (
              <div
                key={rec.title}
                className="flex flex-col justify-between rounded-2xl border border-emerald-200 bg-white p-5 shadow-sm"
              >
                <div>
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold uppercase text-emerald-700">Best Match #{idx + 1}</span>
                    <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-bold text-amber-900">
                      {rec.match_score}% Fit
                    </span>
                  </div>
                  <h3 className="mt-2 text-lg font-bold text-slate-900">{rec.title}</h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-600">{rec.summary}</p>
                  <p className="mt-2 text-xs font-semibold text-emerald-700">{rec.why_it_fits}</p>

                  <div className="mt-4">
                    <div className="text-xs font-bold text-slate-800">Skills to Learn Next</div>
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      {rec.skill_gaps.map((gap) => (
                        <span
                          key={gap}
                          className="rounded-md border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-900"
                        >
                          {gap}
                        </span>
                      ))}
                    </div>
                  </div>

                  <div className="mt-4">
                    <div className="text-xs font-bold text-slate-800">8-Week Simple Plan</div>
                    <ul className="mt-1.5 space-y-1.5 text-xs text-slate-600">
                      {rec.roadmap_steps.map((step) => (
                        <li key={step.title} className="rounded-xl border border-emerald-100 bg-emerald-50/50 p-2.5">
                          <span className="font-semibold text-slate-800">{step.title}</span>
                          <span className="ml-1.5 text-[11px] font-semibold text-emerald-700">({step.timeframe})</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  {rec.recommended_courses && rec.recommended_courses.length > 0 && (
                    <div className="mt-4">
                      <div className="flex items-center gap-1 text-xs font-bold text-slate-800">
                        <BookOpen className="h-3.5 w-3.5 text-emerald-700" />
                        Free Bite-Learning Courses
                      </div>
                      <ul className="mt-1.5 space-y-1.5">
                        {rec.recommended_courses.map((course) => (
                          <li key={course.title}>
                            <a
                              href={course.url}
                              target="_blank"
                              rel="noreferrer"
                              className="flex items-center justify-between rounded-xl border border-amber-200 bg-amber-50/40 px-3 py-2 text-xs hover:bg-amber-100/60"
                            >
                              <div>
                                <div className="font-semibold text-slate-900">{course.title}</div>
                                <div className="text-[11px] text-slate-500">
                                  {course.platform} • {course.duration}
                                </div>
                              </div>
                              <ExternalLink className="h-3.5 w-3.5 shrink-0 text-emerald-700" />
                            </a>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>

                <div className="mt-5 space-y-2">
                  <button
                    type="button"
                    onClick={() => handleRunActionAgent(rec)}
                    disabled={agentLoadingCareer === rec.title}
                    className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-emerald-500 to-lime-400 py-2.5 text-xs font-bold text-slate-950 shadow-sm hover:from-emerald-400 hover:to-amber-300 disabled:opacity-50"
                  >
                    {agentLoadingCareer === rec.title ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Zap className="h-3.5 w-3.5" />
                    )}
                    {agentLoadingCareer === rec.title
                      ? "Agent Running Tools..."
                      : "Execute AI Action Kit (Jobs, Dates & Resume)"}
                  </button>

                  <button
                    type="button"
                    onClick={() => adoptRoadmap(rec)}
                    className="w-full rounded-xl border border-emerald-300 bg-emerald-50 py-2 text-xs font-bold text-emerald-900 transition hover:bg-emerald-100"
                  >
                    {adoptedCareer === rec.title ? "Saved to My Progress ✓" : "Save Plan Only"}
                  </button>
                </div>
              </div>
            ))}
          </div>

          {agentResult && (
            <div className="space-y-5 rounded-3xl border-2 border-emerald-300 bg-white p-6 shadow-md">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-emerald-800">
                  <Zap className="h-5 w-5 text-amber-500" />
                  <h3 className="text-lg font-bold text-slate-900">Your Autonomous AI Action Kit</h3>
                </div>
                <span className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-900">
                  {agentResult.tasks_saved_to_db ? "Saved to Supabase Progress ✓" : "Synced to My Progress ✓"}
                </span>
              </div>

              <p className="text-sm text-slate-700">{agentResult.summary}</p>

              <div className="flex flex-wrap gap-2">
                {agentResult.agent_trace.map((step) => (
                  <span
                    key={step}
                    className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50/70 px-2.5 py-1 text-[11px] font-medium text-emerald-900"
                  >
                    <CheckCircle2 className="h-3 w-3 text-emerald-600" />
                    {step}
                  </span>
                ))}
              </div>

              <div className="grid gap-5 md:grid-cols-2">
                <div className="rounded-2xl border border-emerald-200 bg-emerald-50/30 p-4">
                  <div className="mb-3 flex items-center gap-2 text-sm font-bold text-slate-900">
                    <Briefcase className="h-4 w-4 text-emerald-700" />
                    Live Open Jobs & Internships ({agentResult.opportunities.length})
                  </div>
                  <ul className="space-y-2">
                    {agentResult.opportunities.map((opp, i) => (
                      <li key={`${opp.url}-${i}`}>
                        <a
                          href={opp.url}
                          target="_blank"
                          rel="noreferrer"
                          className="flex items-center justify-between rounded-xl border border-emerald-200 bg-white px-3.5 py-2.5 text-xs hover:border-emerald-400"
                        >
                          <div>
                            <div className="font-bold text-slate-900">{opp.title}</div>
                            <div className="text-[11px] text-slate-500">
                              {opp.company} • {opp.location} ({opp.source})
                            </div>
                          </div>
                          <ExternalLink className="h-3.5 w-3.5 shrink-0 text-emerald-700" />
                        </a>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="space-y-4">
                  <div className="rounded-2xl border border-amber-200 bg-amber-50/40 p-4">
                    <div className="mb-2 flex items-center justify-between">
                      <span className="flex items-center gap-1.5 text-sm font-bold text-slate-900">
                        <FileCheck className="h-4 w-4 text-emerald-700" />
                        Tailored Resume Bullets
                      </span>
                      <button
                        type="button"
                        onClick={() => copyAsset("bullets", agentResult.resume_bullets.map((b) => `• ${b}`).join("\n"))}
                        className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700 hover:underline"
                      >
                        {copiedAsset === "bullets" ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                        {copiedAsset === "bullets" ? "Copied" : "Copy"}
                      </button>
                    </div>
                    <ul className="list-disc space-y-1.5 pl-4 text-xs text-slate-700">
                      {agentResult.resume_bullets.map((b, i) => (
                        <li key={i}>{b}</li>
                      ))}
                    </ul>
                  </div>

                  <div className="rounded-2xl border border-emerald-200 bg-emerald-50/30 p-4">
                    <div className="mb-2 flex items-center justify-between">
                      <span className="flex items-center gap-1.5 text-sm font-bold text-slate-900">
                        <Mail className="h-4 w-4 text-emerald-700" />
                        Ready-to-Send Outreach Email
                      </span>
                      <div className="flex items-center gap-3">
                        <button
                          type="button"
                          onClick={() =>
                            copyAsset("email", `Subject: ${agentResult.cold_email_subject}\n\n${agentResult.cold_email_body}`)
                          }
                          className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700 hover:underline"
                        >
                          {copiedAsset === "email" ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                          {copiedAsset === "email" ? "Copied" : "Copy"}
                        </button>
                        <a
                          href={`mailto:?subject=${encodeURIComponent(agentResult.cold_email_subject)}&body=${encodeURIComponent(agentResult.cold_email_body)}`}
                          className="inline-flex items-center gap-1 rounded-lg bg-amber-200 px-2.5 py-1 text-[11px] font-bold text-slate-950 hover:bg-amber-300"
                        >
                          Open Email App
                        </a>
                      </div>
                    </div>
                    <div className="text-[11px] font-semibold text-slate-600">
                      Subject: {agentResult.cold_email_subject}
                    </div>
                    <p className="mt-1.5 whitespace-pre-wrap text-xs text-slate-700">{agentResult.cold_email_body}</p>
                  </div>
                </div>
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-emerald-200 bg-white p-5 shadow-sm">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-amber-100 text-amber-800">
                <Users className="h-5 w-5" />
              </div>
              <div>
                <div className="text-sm font-bold text-slate-900">
                  We found {result.mentors.length} mentors & {result.peers.length} peers for you!
                </div>
                <div className="text-xs text-slate-600">
                  See people on LinkedIn, ADPList & Topmate you can contact with 1 click.
                </div>
              </div>
            </div>
            <Link
              href="/network"
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-emerald-500 to-lime-400 px-5 py-2.5 text-sm font-bold text-slate-950 shadow-sm hover:from-emerald-400 hover:to-amber-300"
            >
              See Who to Connect With
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50/70 px-5 py-3.5">
            <span className="text-xs font-semibold text-amber-950">
              {feedbackGiven === null
                ? "Were these career recommendations accurate for you?"
                : "Thanks! Your feedback helps YOUTHO measure and improve career match accuracy."}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => handleFeedback(1)}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-bold transition ${
                  feedbackGiven === 1
                    ? "bg-emerald-500 text-slate-950"
                    : "border border-emerald-300 bg-white text-emerald-800 hover:bg-emerald-50"
                }`}
              >
                <ThumbsUp className="h-3.5 w-3.5" />
                Accurate
              </button>
              <button
                type="button"
                onClick={() => handleFeedback(-1)}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-bold transition ${
                  feedbackGiven === -1
                    ? "bg-amber-400 text-slate-950"
                    : "border border-amber-300 bg-white text-amber-900 hover:bg-amber-100"
                }`}
              >
                <ThumbsDown className="h-3.5 w-3.5" />
                Needs Improvement
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
