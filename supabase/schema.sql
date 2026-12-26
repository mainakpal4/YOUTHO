-- YOUTHO Supabase Schema (Run in Supabase SQL Editor)
-- Enables UUID generation and vector extension for future semantic matching
create extension if not exists "pgcrypto";
create extension if not exists "vector";

-- 1. Student & Mentor Profiles (linked to Supabase Auth)
create table if not exists public.profiles (
    id uuid primary key references auth.users(id) on delete cascade,
    email text,
    full_name text not null default '',
    education text not null default '',
    field_of_study text not null default '',
    graduation_year text not null default '',
    skills text[] not null default '{}',
    interests text[] not null default '{}',
    target_career text not null default '',
    bio text not null default '',
    linkedin_url text not null default '',
    role text not null default 'student' check (role in ('student', 'mentor')),
    success_score integer not null default 0,
    updated_at timestamptz not null default now()
);

-- Automatically create a profile row when a new user signs up
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
    insert into public.profiles (id, email, full_name)
    values (
        new.id,
        new.email,
        coalesce(new.raw_user_meta_data ->> 'full_name', '')
    )
    on conflict (id) do nothing;
    return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
    after insert on auth.users
    for each row execute procedure public.handle_new_user();

-- 2. Career Assessments & AI Recommendations
create table if not exists public.assessments (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references auth.users(id) on delete cascade,
    input_payload jsonb not null,
    recommendations jsonb not null,
    selected_career text not null default '',
    created_at timestamptz not null default now()
);

-- 3. Trackable Learning Roadmap Tasks
create table if not exists public.roadmap_tasks (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references auth.users(id) on delete cascade,
    career_title text not null,
    title text not null,
    category text not null default 'skill',
    completed boolean not null default false,
    created_at timestamptz not null default now()
);

-- 4. Personal Document Bank Metadata
create table if not exists public.documents (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references auth.users(id) on delete cascade,
    title text not null,
    category text not null default 'certificate' check (category in ('certificate', 'resume', 'transcript', 'project', 'other')),
    file_path text not null,
    file_name text not null,
    mime_type text,
    file_size bigint,
    created_at timestamptz not null default now()
);

-- 5. Peer-to-Peer Connections inside YOUTHO
create table if not exists public.connections (
    id uuid primary key default gen_random_uuid(),
    requester_id uuid not null references auth.users(id) on delete cascade,
    recipient_id uuid not null references auth.users(id) on delete cascade,
    status text not null default 'pending' check (status in ('pending', 'accepted', 'declined')),
    intro_message text not null default '',
    created_at timestamptz not null default now(),
    unique (requester_id, recipient_id)
);

-- 6. Seeded Community Directory (Starter peers & alumni mentors before full user scale)
create table if not exists public.community_directory (
    id uuid primary key default gen_random_uuid(),
    full_name text not null,
    member_type text not null check (member_type in ('peer', 'mentor')),
    starting_background text not null,
    role_title text not null,
    company_or_college text not null,
    skills text[] not null default '{}',
    target_career text not null,
    bio text not null,
    linkedin_url text not null default ''
);

-- 7. Recommendation Accuracy Feedback (Online evaluation loop)
create table if not exists public.recommendation_feedback (
    id uuid primary key default gen_random_uuid(),
    user_id uuid references auth.users(id) on delete set null,
    selected_career text not null default '',
    top_recommendations text[] not null default '{}',
    rating integer not null check (rating in (-1, 1)),
    chosen_rank integer not null default 0,
    comment text not null default '',
    created_at timestamptz not null default now()
);

alter table public.recommendation_feedback enable row level security;

drop policy if exists "Users insert own or anonymous feedback" on public.recommendation_feedback;
create policy "Users insert own or anonymous feedback"
    on public.recommendation_feedback for insert
    with check (auth.uid() = user_id or user_id is null);

drop policy if exists "Users view own feedback" on public.recommendation_feedback;
create policy "Users view own feedback"
    on public.recommendation_feedback for select to authenticated
    using (auth.uid() = user_id);

-- Row-Level Security (RLS)
alter table public.profiles enable row level security;
alter table public.assessments enable row level security;
alter table public.roadmap_tasks enable row level security;
alter table public.documents enable row level security;
alter table public.connections enable row level security;
alter table public.community_directory enable row level security;

-- Profiles: authenticated users can read all profiles (for networking) and edit their own
drop policy if exists "Profiles readable by authenticated users" on public.profiles;
create policy "Profiles readable by authenticated users"
    on public.profiles for select to authenticated using (true);
drop policy if exists "Users update own profile" on public.profiles;
create policy "Users update own profile"
    on public.profiles for update to authenticated using (auth.uid() = id);
drop policy if exists "Users insert own profile" on public.profiles;
create policy "Users insert own profile"
    on public.profiles for insert to authenticated with check (auth.uid() = id);

-- Assessments: private to owner
drop policy if exists "Users manage own assessments" on public.assessments;
create policy "Users manage own assessments"
    on public.assessments for all to authenticated
    using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Roadmap Tasks: private to owner
drop policy if exists "Users manage own roadmap tasks" on public.roadmap_tasks;
create policy "Users manage own roadmap tasks"
    on public.roadmap_tasks for all to authenticated
    using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Documents: private to owner
drop policy if exists "Users manage own documents" on public.documents;
create policy "Users manage own documents"
    on public.documents for all to authenticated
    using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Connections: visible and editable by requester or recipient
drop policy if exists "Users view own connections" on public.connections;
create policy "Users view own connections"
    on public.connections for select to authenticated
    using (auth.uid() = requester_id or auth.uid() = recipient_id);
drop policy if exists "Users create connection requests" on public.connections;
create policy "Users create connection requests"
    on public.connections for insert to authenticated
    with check (auth.uid() = requester_id);
drop policy if exists "Recipients update connection status" on public.connections;
create policy "Recipients update connection status"
    on public.connections for update to authenticated
    using (auth.uid() = recipient_id or auth.uid() = requester_id);

-- Community Directory: readable by anyone (including demo/preview mode)
drop policy if exists "Community directory readable" on public.community_directory;
create policy "Community directory readable"
    on public.community_directory for select using (true);

-- Storage Bucket for Personal Document Bank
insert into storage.buckets (id, name, public)
values ('documents', 'documents', false)
on conflict (id) do nothing;

drop policy if exists "Users upload own documents" on storage.objects;
create policy "Users upload own documents"
    on storage.objects for insert to authenticated
    with check (bucket_id = 'documents' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "Users view own documents" on storage.objects;
create policy "Users view own documents"
    on storage.objects for select to authenticated
    using (bucket_id = 'documents' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "Users delete own documents" on storage.objects;
create policy "Users delete own documents"
    on storage.objects for delete to authenticated
    using (bucket_id = 'documents' and (storage.foldername(name))[1] = auth.uid()::text);

-- Seed starter peers & mentors once so discovery works immediately
do $$
begin
    if not exists (select 1 from public.community_directory limit 1) then
        insert into public.community_directory
            (full_name, member_type, starting_background, role_title, company_or_college, skills, target_career, bio, linkedin_url)
        values
            ('Aarav Sharma', 'mentor', 'B.Tech CSE from Tier-2 College', 'Machine Learning Engineer', 'Swiggy', ARRAY['Python', 'PyTorch', 'FastAPI', 'SQL', 'MLOps'], 'AI / Machine Learning Engineer', 'Started with Python mini-projects in 2nd year, built open-source Kaggle notebooks, and transitioned into production ML.', 'https://www.linkedin.com/search/results/people/?keywords=Machine+Learning+Engineer+Python'),
            ('Priya Nair', 'mentor', 'B.Com + Self-taught Analytics', 'Senior Product Analyst', 'Razorpay', ARRAY['SQL', 'Python', 'Tableau', 'Product Metrics', 'A/B Testing'], 'Data & Product Analytics', 'Pivoted from commerce into data analytics through portfolio case studies and mentored 20+ students.', 'https://www.linkedin.com/search/results/people/?keywords=Product+Analyst+SQL+Python'),
            ('Rohan Kulkarni', 'mentor', 'BCA Graduate, Web Freelancer', 'Full-Stack Software Engineer', 'Atlassian', ARRAY['TypeScript', 'React', 'Next.js', 'Node.js', 'PostgreSQL'], 'Full-Stack Software Engineer', 'Built campus tools in React and landed remote internships before joining a global product team.', 'https://www.linkedin.com/search/results/people/?keywords=Full+Stack+Engineer+React+Nextjs'),
            ('Ananya Verma', 'mentor', 'B.Des & Frontend Intern', 'Product Designer (UI/UX)', 'CRED', ARRAY['Figma', 'Design Systems', 'User Research', 'Prototyping', 'HTML/CSS'], 'UI/UX & Product Design', 'Turned hackathon prototypes into a case-study portfolio and now mentors aspiring student designers.', 'https://www.linkedin.com/search/results/people/?keywords=Product+Designer+UI+UX+Figma'),
            ('Kabir Mehta', 'peer', 'B.Tech 3rd Year IT', 'Student & Hackathon Builder', 'NIT Surat', ARRAY['Python', 'React', 'FastAPI', 'Supabase'], 'AI / Machine Learning Engineer', 'Building AI study tools and looking for teammates for weekend hackathons and ML paper reading.', ''),
            ('Sneha Das', 'peer', 'B.Sc Data Science 2nd Year', 'Student & Kaggle Competitor', 'IIT Madras BS', ARRAY['Python', 'Pandas', 'SQL', 'Statistics'], 'Data & Product Analytics', 'Practicing SQL + analytics case studies weekly and seeking accountability partners.', ''),
            ('Ishaan Roy', 'peer', 'B.Tech ECE 4th Year', 'Student & Web Developer', 'Jadavpur University', ARRAY['JavaScript', 'Next.js', 'Tailwind CSS', 'PostgreSQL'], 'Full-Stack Software Engineer', 'Transitioning from electronics to full-stack web apps and preparing for product-company interviews.', ''),
            ('Meera Joshi', 'peer', 'BBA Final Year', 'Aspiring Product Manager', 'Symbiosis Pune', ARRAY['Product Strategy', 'Figma', 'SQL', 'User Interviews'], 'Product Management', 'Documenting product teardowns and looking to connect with engineering & design peers.', '');
    end if;
end $$;

-- Explicit grants for Supabase API roles (Publishable/anon, authenticated, and secret/service_role)
grant usage on schema public to anon, authenticated, service_role;
grant select on public.community_directory to anon, authenticated, service_role;
grant all on public.profiles, public.assessments, public.roadmap_tasks, public.documents, public.connections, public.recommendation_feedback to authenticated, service_role;
grant insert on public.recommendation_feedback to anon;
notify pgrst, 'reload schema';
