# YOUTHO — Friendly Career Guide, Mentor Finder & Document Bank

YOUTHO helps students and job seekers discover their best career path in 3 simple steps, learn from free bite-sized courses, connect with mentors across **LinkedIn, ADPList, and Topmate**, and store their certificates in a personal Document Bank.

## Architecture

* **`frontend/`** — Next.js 15 (App Router, TypeScript, Tailwind CSS)
  * `/` — Plain-English 3-step guide
  * `/auth` — Supabase Sign In / Sign Up
  * `/assessment` — Guided 3-step Career Finder wizard with clickable skill/interest chips & free course links
  * `/network` — Multi-platform Mentors (LinkedIn, ADPList, Topmate), Similar Peers, and Voice-enabled Multilingual Career Counselor
  * `/documents` — Personal Document Bank (Supabase Storage)
  * `/dashboard` — Progress Score & Roadmap Checklist
* **`backend/`** — Python FastAPI + Google Gemini (`google-genai`) + Tavily Web Search (`linkedin.com/in`, `topmate.io`, `adplist.org`) + Production JWT Auth & Rate Limiting
* **`supabase/schema.sql`** — PostgreSQL tables, RLS policies, Storage bucket, and starter peer/mentor directory
* **`render.yaml` & `backend/Dockerfile`** — Ready-to-deploy production backend configs

---

## Local Development Setup

### 1. Supabase (Database, Auth & Document Bank)
1. Create a free project at [supabase.com](https://supabase.com/).
2. Open **SQL Editor** → paste [`supabase/schema.sql`](supabase/schema.sql) → click **Run**.
3. Go to **Project Settings → API Keys** and copy your **Project URL** and **Publishable (`sb_publishable_...`) / `anon` public key**.

### 2. Run Backend (`backend/`)
```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
Copy-Item .env.example .env
# Add GEMINI_API_KEY, SUPABASE_URL, SUPABASE_KEY (and optional TAVILY_API_KEY)
.\.venv\Scripts\python.exe -m uvicorn main:app --reload --port 8000
```

### 3. Run Frontend (`frontend/`)
```powershell
cd frontend
npm install
Copy-Item .env.local.example .env.local
# Add NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY
npm run dev
```

---

## Free Public Production Hosting (Multi-User)

1. **Supabase (Database + Auth + Storage — Free Tier):**
   * Enable **Confirm email** under **Authentication → Sign In / Providers → Email** for real public users.
   * Keep **Row-Level Security (RLS)** enabled (already included in `supabase/schema.sql`).
2. **Backend on Render (or Hugging Face Spaces — Free Tier):**
   * Connect your GitHub repo to [render.com](https://render.com/) using [`render.yaml`](render.yaml) (or deploy `backend/Dockerfile` on Hugging Face Spaces).
   * Set env vars: `GEMINI_API_KEY`, `TAVILY_API_KEY`, `SUPABASE_URL`, `SUPABASE_KEY`, `REQUIRE_AUTH=true`, `RATE_LIMIT_PER_HOUR=30`, and `FRONTEND_ORIGIN=https://your-app.vercel.app`.
   * *(Optional)* Add free [Upstash Redis](https://upstash.com/) (`UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`) for distributed rate limiting.
3. **Frontend on Vercel (Free Hobby Plan):**
   * Import the GitHub repo in [vercel.com](https://vercel.com/), set **Root Directory** to `frontend`.
   * Add env vars: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, and `NEXT_PUBLIC_API_URL=https://your-render-backend.onrender.com`.
