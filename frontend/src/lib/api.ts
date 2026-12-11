import { AssessmentInput, AssessmentResponse, MentorMatch, PeerMatch } from "./types";

const API_BASE = process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:8000";

export async function runCareerAssessment(payload: AssessmentInput): Promise<AssessmentResponse> {
  const res = await fetch(`${API_BASE}/api/assess`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    throw new Error(`Assessment failed (${res.status})`);
  }
  return res.json();
}

export async function fetchNetworkMatches(params: {
  education: string;
  skills: string[];
  interests: string[];
  target_career: string;
  full_name: string;
}): Promise<{ mentors: MentorMatch[]; peers: PeerMatch[]; search_mode: string }> {
  const res = await fetch(`${API_BASE}/api/network/match`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(params),
  });
  if (!res.ok) {
    throw new Error(`Network match failed (${res.status})`);
  }
  return res.json();
}

export async function sendCoachMessage(params: {
  message: string;
  student_context: string;
  history: { role: "user" | "assistant"; content: string }[];
}): Promise<{ reply: string; ai_mode: string }> {
  const res = await fetch(`${API_BASE}/api/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(params),
  });
  if (!res.ok) {
    throw new Error(`Chat failed (${res.status})`);
  }
  return res.json();
}
