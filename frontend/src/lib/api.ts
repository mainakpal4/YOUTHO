import { getSupabase } from "./supabase";
import { AgentExecuteResponse, AssessmentInput, AssessmentResponse, MentorMatch, PeerMatch } from "./types";

const API_BASE = process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:8000";

async function buildAuthHeaders(): Promise<Record<string, string>> {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  const supabase = getSupabase();
  if (supabase) {
    const { data } = await supabase.auth.getSession();
    const token = data.session?.access_token;
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }
  }
  return headers;
}

async function parseErrorMessage(res: Response, fallback: string): Promise<string> {
  try {
    const data = await res.json();
    if (data?.detail) return String(data.detail);
  } catch {
    // ignore json parse failure
  }
  return `${fallback} (${res.status})`;
}

export async function runCareerAssessment(payload: AssessmentInput): Promise<AssessmentResponse> {
  const res = await fetch(`${API_BASE}/api/assess`, {
    method: "POST",
    headers: await buildAuthHeaders(),
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res, "Could not run career check"));
  }
  return res.json();
}

export async function fetchNetworkMatches(params: {
  education: string;
  skills: string[];
  interests: string[];
  target_career: string;
  full_name: string;
  language?: string;
}): Promise<{ mentors: MentorMatch[]; peers: PeerMatch[]; search_mode: string }> {
  const res = await fetch(`${API_BASE}/api/network/match`, {
    method: "POST",
    headers: await buildAuthHeaders(),
    body: JSON.stringify(params),
  });
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res, "Could not find mentors right now"));
  }
  return res.json();
}

export async function sendCoachMessage(params: {
  message: string;
  student_context: string;
  history: { role: "user" | "assistant"; content: string }[];
  language?: string;
}): Promise<{ reply: string; ai_mode: string }> {
  const res = await fetch(`${API_BASE}/api/chat`, {
    method: "POST",
    headers: await buildAuthHeaders(),
    body: JSON.stringify(params),
  });
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res, "Could not reach your career guide"));
  }
  return res.json();
}

export async function extractSkillsFromPdf(
  file: File
): Promise<{ file_name: string; detected_skills: string[]; preview: string }> {
  const formData = new FormData();
  formData.append("file", file);

  const headers = await buildAuthHeaders();
  delete headers["Content-Type"];

  const res = await fetch(`${API_BASE}/api/extract-skills`, {
    method: "POST",
    headers,
    body: formData,
  });
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res, "Could not read skills from PDF"));
  }
  return res.json();
}

export async function submitRecommendationFeedback(params: {
  selected_career: string;
  top_recommendations: string[];
  rating: 1 | -1;
  chosen_rank?: number;
  comment?: string;
}): Promise<{ saved: boolean; storage: string }> {
  const res = await fetch(`${API_BASE}/api/feedback`, {
    method: "POST",
    headers: await buildAuthHeaders(),
    body: JSON.stringify(params),
  });
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res, "Could not save feedback"));
  }
  return res.json();
}

export async function runAgentActions(params: {
  full_name: string;
  education: string;
  skills: string[];
  uploaded_certificates: string[];
  target_career: string;
  skill_gaps: string[];
  language?: string;
  save_to_progress?: boolean;
}): Promise<AgentExecuteResponse> {
  const res = await fetch(`${API_BASE}/api/agent/execute`, {
    method: "POST",
    headers: await buildAuthHeaders(),
    body: JSON.stringify(params),
  });
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res, "Could not run AI action plan"));
  }
  return res.json();
}
