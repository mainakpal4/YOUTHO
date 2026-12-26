export interface RoadmapStep {
  title: string;
  category: "skill" | "project" | "networking" | "certification";
  timeframe: string;
}

export interface CourseSuggestion {
  title: string;
  platform: string;
  url: string;
  duration: string;
}

export interface CareerRecommendation {
  title: string;
  match_score: number;
  summary: string;
  why_it_fits: string;
  skill_gaps: string[];
  roadmap_steps: RoadmapStep[];
  recommended_courses?: CourseSuggestion[];
  linkedin_search_query: string;
}

export interface MentorMatch {
  name: string;
  headline: string;
  background_similarity: string;
  linkedin_url: string;
  platform?: string;
  source:
    | "linkedin_live"
    | "topmate"
    | "adplist"
    | "youtube"
    | "youtho_directory"
    | "linkedin_search_link";
  outreach_message: string;
}

export interface PeerMatch {
  id: string;
  full_name: string;
  starting_background: string;
  role_title: string;
  company_or_college: string;
  skills: string[];
  target_career: string;
  bio: string;
  match_reason: string;
  similarity_score: number;
}

export interface AssessmentInput {
  full_name: string;
  education: string;
  field_of_study: string;
  skills: string[];
  interests: string[];
  experience_level: string;
  work_preference: string;
  goals: string;
  uploaded_certificates: string[];
  language?: string;
}

export interface AssessmentResponse {
  analysis_summary: string;
  agent_steps: string[];
  recommendations: CareerRecommendation[];
  mentors: MentorMatch[];
  peers: PeerMatch[];
  ai_mode: "gemini_agentic" | "smart_fallback";
}

export interface DocumentItem {
  id: string;
  title: string;
  category: "certificate" | "resume" | "transcript" | "project" | "other";
  file_name: string;
  file_path: string;
  file_size?: number;
  created_at: string;
}

export interface RoadmapTaskItem {
  id: string;
  career_title: string;
  title: string;
  category: string;
  completed: boolean;
}

export interface OpportunityItem {
  title: string;
  company: string;
  location: string;
  url: string;
  source: string;
}

export interface DatedTaskItem {
  title: string;
  category: string;
  due_date: string;
}

export interface AgentExecuteResponse {
  summary: string;
  agent_trace: string[];
  opportunities: OpportunityItem[];
  dated_tasks: DatedTaskItem[];
  tasks_saved_to_db: boolean;
  resume_bullets: string[];
  cold_email_subject: string;
  cold_email_body: string;
  ai_mode: "groq_tool_agent" | "smart_fallback";
}
