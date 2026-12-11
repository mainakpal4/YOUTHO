# YOUTHO — AI Career Assessment, Peer Networking & Document Bank

YOUTHO helps students discover their optimal career path using **Agentic AI**, connect with peers who share similar backgrounds and aspirations, discover successful LinkedIn professionals to learn from, and manage their certificates in a personal Document Bank.

## Architecture

* **`frontend/`** — Next.js 15 (App Router, TypeScript, Tailwind CSS)
  * `/` — Overview & quick navigation
  * `/auth` — Supabase Authentication (Sign In / Sign Up)
  * `/assessment` — Student Career Assessment + Agentic AI Recommendations & 8-Week Roadmaps
  * `/network` — Similar-Background Peers, LinkedIn Mentor Discovery (+ AI-drafted outreach), and AI Career Coach
  * `/documents` — Personal Document Bank (Supabase Storage)
  * `/dashboard` — Progress Tracker & Success-o-meter
* **`backend/`** — Python FastAPI + Google Gemini (`google-genai`) + Tavily Web Search (`site:linkedin.com/in`)
* **`supabase/schema.sql`** — PostgreSQL tables, Row-Level Security (RLS) policies, Storage bucket, and starter peer/mentor directory
* **`legacy/`** — Original early prototype files preserved for reference

---

## Quick Setup (Beginner-Friendly)

### 1. Set up Supabase (Database, Auth & Document Bank)
1. Create a free project at [supabase.com](https://supabase.com/).
2. Open **SQL Editor** → paste the contents of [`supabase/schema.sql`](supabase/schema.sql) → click **Run**.
3. Go to **Project Settings → API** and copy your **Project URL** and **anon public key**.

### 2. Get Free AI & Search Keys
* **Gemini API Key (Recommended):** Get a free key at [aistudio.google.com](https://aistudio.google.com/).
* **Tavily API Key (Optional, for live `site:linkedin.com/in` mentor search):** Get a free tier key at [tavily.com](https://tavily.com/).

*(Note: Even without keys, YOUTHO runs cleanly in built-in fallback mode so you can test the full UI immediately.)*

### 3. Run the FastAPI Backend
```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
Copy-Item .env.example .env
# Fill in GEMINI_API_KEY, SUPABASE_URL, SUPABASE_KEY (and optional TAVILY_API_KEY) in backend\.env
.\.venv\Scripts\python.exe -m uvicorn main:app --reload --port 8000
```

### 4. Run the Next.js Frontend
Open a second terminal:
```powershell
cd frontend
npm install
Copy-Item .env.local.example .env.local
# Fill in NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY in frontend\.env.local
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.
