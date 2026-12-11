"""Supabase client helper and peer/mentor directory lookup."""

import os
from functools import lru_cache
from typing import Any

from supabase import Client, create_client

FALLBACK_DIRECTORY: list[dict[str, Any]] = [
    {
        "id": "seed-mentor-1",
        "full_name": "Aarav Sharma",
        "member_type": "mentor",
        "starting_background": "B.Tech CSE from Tier-2 College",
        "role_title": "Machine Learning Engineer",
        "company_or_college": "Swiggy",
        "skills": ["Python", "PyTorch", "FastAPI", "SQL", "MLOps"],
        "target_career": "AI / Machine Learning Engineer",
        "bio": "Started with Python mini-projects in 2nd year, built Kaggle notebooks, and transitioned into production ML.",
        "linkedin_url": "https://www.linkedin.com/search/results/people/?keywords=Machine+Learning+Engineer+Python",
    },
    {
        "id": "seed-mentor-2",
        "full_name": "Priya Nair",
        "member_type": "mentor",
        "starting_background": "B.Com + Self-taught Analytics",
        "role_title": "Senior Product Analyst",
        "company_or_college": "Razorpay",
        "skills": ["SQL", "Python", "Tableau", "Product Metrics", "A/B Testing"],
        "target_career": "Data & Product Analytics",
        "bio": "Pivoted from commerce into data analytics through portfolio case studies and mentored 20+ students.",
        "linkedin_url": "https://www.linkedin.com/search/results/people/?keywords=Product+Analyst+SQL+Python",
    },
    {
        "id": "seed-mentor-3",
        "full_name": "Rohan Kulkarni",
        "member_type": "mentor",
        "starting_background": "BCA Graduate, Web Freelancer",
        "role_title": "Full-Stack Software Engineer",
        "company_or_college": "Atlassian",
        "skills": ["TypeScript", "React", "Next.js", "Node.js", "PostgreSQL"],
        "target_career": "Full-Stack Software Engineer",
        "bio": "Built campus tools in React and landed remote internships before joining a global product team.",
        "linkedin_url": "https://www.linkedin.com/search/results/people/?keywords=Full+Stack+Engineer+React+Nextjs",
    },
    {
        "id": "seed-mentor-4",
        "full_name": "Ananya Verma",
        "member_type": "mentor",
        "starting_background": "B.Des & Frontend Intern",
        "role_title": "Product Designer (UI/UX)",
        "company_or_college": "CRED",
        "skills": ["Figma", "Design Systems", "User Research", "Prototyping", "HTML/CSS"],
        "target_career": "UI/UX & Product Design",
        "bio": "Turned hackathon prototypes into a case-study portfolio and mentors aspiring student designers.",
        "linkedin_url": "https://www.linkedin.com/search/results/people/?keywords=Product+Designer+UI+UX+Figma",
    },
    {
        "id": "seed-peer-1",
        "full_name": "Kabir Mehta",
        "member_type": "peer",
        "starting_background": "B.Tech 3rd Year IT",
        "role_title": "Student & Hackathon Builder",
        "company_or_college": "NIT Surat",
        "skills": ["Python", "React", "FastAPI", "Supabase"],
        "target_career": "AI / Machine Learning Engineer",
        "bio": "Building AI study tools and looking for teammates for weekend hackathons and ML paper reading.",
        "linkedin_url": "",
    },
    {
        "id": "seed-peer-2",
        "full_name": "Sneha Das",
        "member_type": "peer",
        "starting_background": "B.Sc Data Science 2nd Year",
        "role_title": "Student & Kaggle Competitor",
        "company_or_college": "IIT Madras BS",
        "skills": ["Python", "Pandas", "SQL", "Statistics"],
        "target_career": "Data & Product Analytics",
        "bio": "Practicing SQL and analytics case studies weekly and seeking accountability partners.",
        "linkedin_url": "",
    },
    {
        "id": "seed-peer-3",
        "full_name": "Ishaan Roy",
        "member_type": "peer",
        "starting_background": "B.Tech ECE 4th Year",
        "role_title": "Student & Web Developer",
        "company_or_college": "Jadavpur University",
        "skills": ["JavaScript", "Next.js", "Tailwind CSS", "PostgreSQL"],
        "target_career": "Full-Stack Software Engineer",
        "bio": "Transitioning from electronics to full-stack web apps and preparing for product-company interviews.",
        "linkedin_url": "",
    },
    {
        "id": "seed-peer-4",
        "full_name": "Meera Joshi",
        "member_type": "peer",
        "starting_background": "BBA Final Year",
        "role_title": "Aspiring Product Manager",
        "company_or_college": "Symbiosis Pune",
        "skills": ["Product Strategy", "Figma", "SQL", "User Interviews"],
        "target_career": "Product Management",
        "bio": "Documenting product teardowns and looking to connect with engineering and design peers.",
        "linkedin_url": "",
    },
]


@lru_cache(maxsize=1)
def get_supabase_client() -> Client | None:
    """Return a cached Supabase client if credentials are configured."""
    url = os.getenv("SUPABASE_URL", "").strip()
    key = os.getenv("SUPABASE_KEY", "").strip()
    if not url or not key:
        return None
    try:
        return create_client(url, key)
    except Exception:
        return None


def fetch_community_members() -> list[dict[str, Any]]:
    """Fetch peers and mentors from Supabase, falling back to starter directory."""
    client = get_supabase_client()
    if client is None:
        return FALLBACK_DIRECTORY

    members: list[dict[str, Any]] = []
    try:
        dir_resp = client.table("community_directory").select("*").execute()
        if dir_resp.data:
            members.extend(dir_resp.data)
    except Exception:
        return FALLBACK_DIRECTORY

    try:
        prof_resp = (
            client.table("profiles")
            .select("id, full_name, education, field_of_study, skills, target_career, bio, linkedin_url, role")
            .neq("full_name", "")
            .limit(50)
            .execute()
        )
        for row in prof_resp.data or []:
            members.append(
                {
                    "id": str(row.get("id", "")),
                    "full_name": row.get("full_name") or "YOUTHO Member",
                    "member_type": "mentor" if row.get("role") == "mentor" else "peer",
                    "starting_background": row.get("education") or row.get("field_of_study") or "Student",
                    "role_title": row.get("target_career") or "YOUTHO Learner",
                    "company_or_college": row.get("field_of_study") or "YOUTHO Community",
                    "skills": row.get("skills") or [],
                    "target_career": row.get("target_career") or "",
                    "bio": row.get("bio") or "Active YOUTHO member exploring career growth.",
                    "linkedin_url": row.get("linkedin_url") or "",
                }
            )
    except Exception:
        # profiles table may require user JWT when using anon key; directory still works
        pass

    return members or FALLBACK_DIRECTORY
