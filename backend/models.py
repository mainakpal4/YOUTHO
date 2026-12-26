"""Pydantic request and response models for the YOUTHO FastAPI backend."""

from typing import Literal
from pydantic import BaseModel, Field


class AssessmentInput(BaseModel):
    full_name: str = Field(default="Student", description="Student's display name")
    education: str = Field(..., description="Degree or academic stage, e.g., B.Tech CSE 3rd Year")
    field_of_study: str = Field(default="", description="Major or academic stream")
    skills: list[str] = Field(default_factory=list, description="Current technical or soft skills")
    interests: list[str] = Field(default_factory=list, description="Topics or industries of interest")
    experience_level: str = Field(default="Beginner", description="Beginner, Intermediate, or Advanced")
    work_preference: str = Field(default="Building products", description="Preferred work style")
    goals: str = Field(default="", description="Career goals or dream roles")
    uploaded_certificates: list[str] = Field(default_factory=list, description="Document titles from Document Bank")
    language: str = Field(default="English", description="Preferred output language for recommendations")


class RoadmapStep(BaseModel):
    title: str
    category: Literal["skill", "project", "networking", "certification"] = "skill"
    timeframe: str = "Week 1-2"


class CourseSuggestion(BaseModel):
    title: str
    platform: str
    url: str
    duration: str = "Free • Bite-sized"


class CareerRecommendation(BaseModel):
    title: str
    match_score: int = Field(ge=0, le=100)
    summary: str
    why_it_fits: str
    skill_gaps: list[str]
    roadmap_steps: list[RoadmapStep]
    recommended_courses: list[CourseSuggestion] = Field(default_factory=list)
    linkedin_search_query: str


class MentorMatch(BaseModel):
    name: str
    headline: str
    background_similarity: str
    linkedin_url: str
    platform: str = "LinkedIn"
    source: Literal[
        "linkedin_live",
        "topmate",
        "adplist",
        "youtube",
        "youtho_directory",
        "linkedin_search_link",
    ]
    outreach_message: str


class PeerMatch(BaseModel):
    id: str
    full_name: str
    starting_background: str
    role_title: str
    company_or_college: str
    skills: list[str]
    target_career: str
    bio: str
    match_reason: str
    similarity_score: int = Field(ge=0, le=100)


class AssessmentResponse(BaseModel):
    analysis_summary: str
    agent_steps: list[str]
    recommendations: list[CareerRecommendation]
    mentors: list[MentorMatch]
    peers: list[PeerMatch]
    ai_mode: Literal["gemini_agentic", "smart_fallback"]


class NetworkQueryInput(BaseModel):
    education: str = ""
    skills: list[str] = Field(default_factory=list)
    interests: list[str] = Field(default_factory=list)
    target_career: str
    full_name: str = "Student"
    language: str = "English"


class NetworkResponse(BaseModel):
    mentors: list[MentorMatch]
    peers: list[PeerMatch]
    search_mode: str


class ChatMessage(BaseModel):
    role: Literal["user", "assistant"]
    content: str


class ChatRequest(BaseModel):
    message: str
    student_context: str = ""
    history: list[ChatMessage] = Field(default_factory=list)
    language: str = "English"


class ChatResponse(BaseModel):
    reply: str
    ai_mode: Literal["gemini", "smart_fallback"]


class FeedbackInput(BaseModel):
    selected_career: str = ""
    top_recommendations: list[str] = Field(default_factory=list)
    rating: Literal[1, -1]
    chosen_rank: int = Field(default=0, ge=0, le=3)
    comment: str = ""


class AgentExecuteInput(BaseModel):
    full_name: str = "Student"
    education: str = ""
    skills: list[str] = Field(default_factory=list)
    uploaded_certificates: list[str] = Field(default_factory=list)
    target_career: str
    skill_gaps: list[str] = Field(default_factory=list)
    language: str = "English"
    save_to_progress: bool = True


class OpportunityItem(BaseModel):
    title: str
    company: str
    location: str
    url: str
    source: str


class DatedTaskItem(BaseModel):
    title: str
    category: str
    due_date: str


class AgentExecuteResponse(BaseModel):
    summary: str
    agent_trace: list[str]
    opportunities: list[OpportunityItem]
    dated_tasks: list[DatedTaskItem]
    tasks_saved_to_db: bool
    resume_bullets: list[str]
    cold_email_subject: str
    cold_email_body: str
    ai_mode: Literal["groq_tool_agent", "smart_fallback"]
