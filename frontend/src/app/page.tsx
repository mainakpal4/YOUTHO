import Link from "next/link";
import { ArrowRight, Bot, Compass, FileText, TrendingUp, Users } from "lucide-react";

const FEATURES = [
  {
    icon: Compass,
    title: "AI Career Assessment",
    description:
      "Enter your education, skills, and goals. Our Agentic AI evaluates your strengths and ranks your top 3 optimal career paths with skill-gap roadmaps.",
    href: "/assessment",
    cta: "Start Assessment",
  },
  {
    icon: Users,
    title: "Similar Peers & LinkedIn Mentors",
    description:
      "Connect with students on a similar journey and discover professionals on LinkedIn who started from your background—complete with tailored outreach drafts.",
    href: "/network",
    cta: "Explore Network",
  },
  {
    icon: FileText,
    title: "Personal Document Bank",
    description:
      "Store certificates, resumes, and project proofs securely in Supabase Storage while boosting your Success-o-meter.",
    href: "/documents",
    cta: "Open Document Bank",
  },
  {
    icon: TrendingUp,
    title: "Progress & Success-o-meter",
    description:
      "Track your personalized 8-week learning roadmap, completed skills, and mentorship milestones in one dashboard.",
    href: "/dashboard",
    cta: "View Progress",
  },
];

export default function HomePage() {
  return (
    <div className="space-y-12">
      <section className="rounded-3xl border border-emerald-900/60 bg-gradient-to-br from-emerald-950/80 via-[#0d1612] to-[#090d0b] p-8 md:p-12">
        <div className="inline-flex items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-xs font-medium text-emerald-300">
          <Bot className="h-3.5 w-3.5" />
          Powered by Agentic AI + Supabase
        </div>

        <h1 className="mt-4 max-w-3xl text-3xl font-bold tracking-tight text-white md:text-5xl">
          Find your optimal career path—and connect with people who walked it before you.
        </h1>

        <p className="mt-4 max-w-2xl text-base text-slate-300 md:text-lg">
          YOUTHO helps students analyze their background, discover high-fit careers, match with peers sharing similar
          aspirations, find successful LinkedIn professionals to learn from, and manage their certificates in one
          place.
        </p>

        <div className="mt-8 flex flex-wrap gap-4">
          <Link
            href="/assessment"
            className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-5 py-3 text-sm font-semibold text-slate-950 transition hover:bg-emerald-400"
          >
            Take Career Assessment
            <ArrowRight className="h-4 w-4" />
          </Link>
          <Link
            href="/network"
            className="inline-flex items-center gap-2 rounded-xl border border-emerald-700/70 bg-emerald-950/40 px-5 py-3 text-sm font-semibold text-emerald-200 transition hover:bg-emerald-900/40"
          >
            Find Peers & Mentors
          </Link>
        </div>
      </section>

      <section className="grid gap-5 md:grid-cols-2">
        {FEATURES.map(({ icon: Icon, title, description, href, cta }) => (
          <div
            key={title}
            className="flex flex-col justify-between rounded-2xl border border-slate-800 bg-[#101714] p-6 transition hover:border-emerald-700/70"
          >
            <div>
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-400">
                <Icon className="h-5 w-5" />
              </div>
              <h2 className="mt-4 text-xl font-semibold text-white">{title}</h2>
              <p className="mt-2 text-sm leading-relaxed text-slate-400">{description}</p>
            </div>
            <Link
              href={href}
              className="mt-6 inline-flex items-center gap-1.5 text-sm font-semibold text-emerald-400 hover:text-emerald-300"
            >
              {cta}
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        ))}
      </section>
    </div>
  );
}
