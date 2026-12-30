# YOUTHO — AI Career Guide, Mentor Discovery & Document Bank

**YOUTHO** is a friendly, multilingual career assessment and networking platform built for students and job seekers. Instead of leaving users guessing what career fits them, YOUTHO evaluates their education, skills, goals, and uploaded documents to recommend optimal career paths, execute real action plans (live internships, dated study milestones, resume bullets, and outreach emails), and connect them with peers and professionals across LinkedIn, ADPList, and Topmate.

* **Live App (Frontend):** [https://youtho.vercel.app](https://youtho.vercel.app)
* **Live API (Backend):** [https://youtho.onrender.com/health](https://youtho.onrender.com/health)

---

## Screenshots

| Home — Guided 3-Step Career Journey | Sign Up / Sign In (Supabase Auth) |
| :---: | :---: |
| ![YOUTHO Home Page](docs/screenshots/home.jpg) | ![YOUTHO Auth Page](docs/screenshots/auth.jpg) |

---

## System Architecture

```mermaid
flowchart LR
    User["Student / Job Seeker (Browser + Web Speech API)"] --> Vercel["Frontend: Next.js 15 + Tailwind CSS (Vercel)"]

    Vercel -->|Auth, Profiles, Documents, Feedback| Supa["Supabase (Auth + PostgreSQL + RLS + Storage)"]
    Vercel -->|REST + Bearer JWT| Render["Backend: FastAPI + Rate Limiter (Render Docker)"]

    subgraph AI["Hybrid Recommender & Agentic Action Engine"]
        PDF["PDF Skill Extractor (pypdf)"]
        Rec["Hybrid Recommender (12-Career Taxonomy + TF N-Gram + Groq LLM Reranker)"]
        Agent["Agentic Action Runner (Groq Tool-Calling Loop)"]
    end

    Render --> PDF
    Render --> Rec
    Render --> Agent

    Agent -->|Tool 1: Open Jobs| Jobs["Remotive API + Tavily Search"]
    Agent -->|Tool 2: Dated Tasks| Supa
    Agent -->|Tool 3: Resume & Email| User
    Render -->|Multi-Platform Mentors| Mentors["LinkedIn + ADPList + Topmate + YOUTHO Directory"]
```

---

## Key Features

1. **Layman-Friendly 3-Step Career Finder (`/assessment`)**
   * Tap-to-select skill & interest chips, optional **PDF Resume/Certificate Skill Auto-Fill** (`pypdf`), and **6-language support** (`English`, `हिन्दी`, `বাংলা`, `தமிழ்`, `తెలుగు`, `मराठी`).
   * Ranks the **top 3 optimal career paths** with fit percentages, skill gaps, week-by-week roadmaps, and free bite-sized courses (Kaggle Learn, freeCodeCamp, Coursera, SWAYAM/NPTEL, TryHackMe, Figma Learn).
2. **Autonomous Agentic AI Action Runner (`POST /api/agent/execute`)**
   * Uses Groq (`openai/gpt-oss-120b`) function calling to execute 3 concrete tools in sequence:
     * `fetch_live_opportunities` — pulls currently open remote/entry-level jobs and internships via Remotive & Tavily.
     * `build_dated_study_plan` — creates 6 milestones with due dates and saves them into Supabase `roadmap_tasks`.
     * `generate_career_assets` — drafts tailored ATS resume bullet points and a ready-to-send outreach email (`mailto:` + 1-click copy).
3. **Peers, Mentors & Voice Career Counselor (`/network`)**
   * Matches similar YOUTHO peers by overlapping skills/goals and discovers mentors across **LinkedIn**, **ADPList**, and **Topmate** with AI-drafted intro messages.
   * Includes a multilingual **AI Career Counselor** with browser **Voice Input (`SpeechRecognition`)** and **Read Aloud (`speechSynthesis`)**.
4. **Personal Document Bank & Progress Tracker (`/documents`, `/dashboard`)**
   * Private per-user file storage in Supabase (`documents` bucket with RLS policies) and an interactive **Success-o-meter** + milestone checklist.

---

## Recommendation Engine & Accuracy Evaluation

### How Recommendations Are Computed
1. **Normalized 12-Career Taxonomy (`backend/career_catalog.py`):** Covers 12 diverse tracks (AI/ML, Full-Stack, Data Analytics, UI/UX, Product Management, Cloud/DevOps, Cybersecurity, Digital Marketing, Financial Analysis, Embedded/IoT, Technical/Content Writing, EdTech) with synonym normalization (`js` → `javascript`, `b.com` → `commerce`, `scams/passwords` → `cybersecurity`, `sensors/soldering` → `embedded`).
2. **Local Semantic Similarity (`backend/recommender.py`):** Word + character n-gram TF cosine similarity handles everyday phrasing alongside structured skills.
3. **Grounded LLM Reranker:** Reranks top candidates with Groq (`openai/gpt-oss-120b`) or Gemini (`gemini-2.5-flash` when available), preserving calibrated fit scores and verified course links.

### Measured Accuracy Scores (`backend/eval_accuracy.py`)
* **Evaluation Dataset (`backend/benchmark_cases.json`):** A curated 30-case golden test suite covering all 12 careers (24 standard student profiles with real degree/skill abbreviations + 6 harder layman-phrased profiles with zero technical buzzwords).
* **Online Feedback Loop:** Live users can also rate results (**Accurate 👍 / Needs Improvement 👎**) via `POST /api/feedback` stored in Supabase `recommendation_feedback`.

| Evaluation Mode | Cases | Top-1 Accuracy | Top-3 Hit Rate | MRR |
| :--- | :---: | :---: | :---: | :---: |
| Hybrid Taxonomy + TF N-Gram | 30 | **96.7%** | **100.0%** | **0.983** |
| Hybrid + Live Groq LLM Reranker | 30 | **96.7%** | **100.0%** | **0.983** |

Run the benchmark locally:
```powershell
cd backend
.\.venv\Scripts\python.exe eval_accuracy.py --with-llm
```

---

## Tech Stack

| Layer | Technology |
| :--- | :--- |
| **Frontend** | Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS, Lucide Icons (hosted on **Vercel**) |
| **Backend** | Python, FastAPI, Uvicorn, Pydantic, `pypdf`, `httpx` (hosted on **Render** via Docker) |
| **AI & Search** | Groq (`openai/gpt-oss-120b` tool calling & reranking), Google `google-genai`, Tavily Web Search, Remotive Jobs API |
| **Database, Auth & Storage** | Supabase (PostgreSQL, Row-Level Security, Supabase Auth JWT, Private Storage Bucket) |

---

## Project Structure

```text
YOUTHO_2026/
├── backend/
│   ├── main.py               # FastAPI app, Supabase JWT auth guard, rate limiter, endpoints
│   ├── career_catalog.py     # 12-career taxonomy, layman synonym normalizer, verified courses
│   ├── recommender.py        # Hybrid taxonomy + TF n-gram + LLM reranker
│   ├── action_agent.py       # Autonomous Groq tool-calling Career Action Runner
│   ├── agent.py              # Peer matcher, multi-platform mentor search, multilingual chat
│   ├── supabase_service.py   # Supabase client & community directory loader
│   ├── models.py             # Pydantic request/response schemas
│   ├── benchmark_cases.json  # 30-case evaluation dataset
│   ├── eval_accuracy.py      # Offline accuracy benchmark (Top-1, Top-3, MRR)
│   ├── Dockerfile            # Production container for Render
│   └── requirements.txt
├── frontend/
│   └── src/
│       ├── app/              # Next.js routes: /, /auth, /assessment, /network, /documents, /dashboard
│       ├── components/       # Navbar with language switcher
│       └── lib/              # API client, Supabase client, TypeScript types, language context
├── supabase/
│   └── schema.sql            # Full Postgres schema, RLS policies, grants, storage bucket & seed data
├── docs/screenshots/         # UI screenshots
├── render.yaml               # Render deployment blueprint
└── legacy/                   # Archived early HTML/Flask prototype
```

---

## Local Development Setup

### 1. Supabase Setup
1. Create a free project at [supabase.com](https://supabase.com/).
2. Open **SQL Editor → New query**, paste [`supabase/schema.sql`](supabase/schema.sql), and click **Run**.
3. Copy your **Project URL**, **Publishable key (`sb_publishable_...`)**, and **Secret key (`sb_secret_...`)** from **Project Settings → API Keys**.

### 2. Backend (`backend/`)
```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
Copy-Item .env.example .env
# Fill in GROQ_API_KEY, TAVILY_API_KEY, SUPABASE_URL, SUPABASE_KEY in backend\.env
.\.venv\Scripts\python.exe -m uvicorn main:app --reload --port 8000
```

### 3. Frontend (`frontend/`)
```powershell
cd frontend
npm install
Copy-Item .env.local.example .env.local
# Fill in NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY, NEXT_PUBLIC_API_URL in frontend\.env.local
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

---

## Production Deployment (Free Tier)
* **Backend (Render):** Deploy `backend/` using [Dockerfile](backend/Dockerfile) or [render.yaml](render.yaml) with `PORT=8000`, `REQUIRE_AUTH=true`, `FRONTEND_ORIGIN=https://your-app.vercel.app`, and your API keys.
* **Frontend (Vercel):** Set **Root Directory** to `frontend`, add `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, and `NEXT_PUBLIC_API_URL` as **`Config`** variables, and deploy.
* **Supabase Auth:** Set **Site URL** to `https://your-app.vercel.app` and add `https://your-app.vercel.app/**` to **Redirect URLs**.
