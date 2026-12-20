"use client";

import Link from "next/link";
import { ArrowRight, CheckCircle2, Compass, FileText, Sparkles, TrendingUp, Users } from "lucide-react";
import { useLanguage } from "@/lib/language";

const SIMPLE_STEPS = [
  {
    step: "Step 1",
    title: "Tell us about yourself",
    description: "Pick your education, interests, and skills with easy tap-to-select buttons—takes 1 minute.",
    href: "/assessment",
    cta: "Start Career Finder",
    badge: "bg-emerald-100 text-emerald-800",
    icon: Compass,
  },
  {
    step: "Step 2",
    title: "See your best career matches",
    description: "Get your top 3 career paths, free bite-sized courses, and a simple week-by-week plan.",
    href: "/assessment",
    cta: "View Sample Plan",
    badge: "bg-amber-100 text-amber-900",
    icon: Sparkles,
  },
  {
    step: "Step 3",
    title: "Connect with real mentors & peers",
    description:
      "Find professionals on LinkedIn, ADPList, and Topmate who started like you—plus ready-to-send intro messages.",
    href: "/network",
    cta: "Find Mentors & Peers",
    badge: "bg-lime-100 text-lime-900",
    icon: Users,
  },
];

const QUICK_TOOLS = [
  {
    icon: FileText,
    title: "Save Certificates & Resume",
    description: "Keep all your certificates, marksheets, and resumes safely in one personal folder.",
    href: "/documents",
    cta: "Open My Documents",
  },
  {
    icon: TrendingUp,
    title: "Track Your Progress Score",
    description: "Check off weekly learning tasks and watch your readiness score grow.",
    href: "/dashboard",
    cta: "See My Progress",
  },
];

export default function HomePage() {
  const { t } = useLanguage();

  return (
    <div className="space-y-10">
      <section className="relative overflow-hidden rounded-3xl border border-emerald-200 bg-gradient-to-br from-emerald-50 via-white to-amber-50 p-7 shadow-sm md:p-12">
        <div className="inline-flex items-center gap-2 rounded-full border border-amber-300/80 bg-amber-100/90 px-3.5 py-1 text-xs font-bold text-amber-900">
          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-700" />
          100% Free • Simple 3-Step Career Guide
        </div>

        <h1 className="mt-5 max-w-3xl text-3xl font-extrabold tracking-tight text-slate-900 md:text-5xl">
          Confused about what career to choose next? Let&apos;s figure it out together.
        </h1>

        <p className="mt-4 max-w-2xl text-base leading-relaxed text-slate-600 md:text-lg">
          Answer a few easy questions about what you study and enjoy. YOUTHO shows you the best career paths for you,
          free courses to get started, and real people on LinkedIn and mentoring platforms you can talk to.
        </p>

        <div className="mt-8 flex flex-wrap gap-4">
          <Link
            href="/assessment"
            className="inline-flex items-center gap-2 rounded-2xl bg-gradient-to-r from-emerald-500 to-lime-400 px-7 py-3.5 text-base font-bold text-slate-950 shadow-md transition hover:from-emerald-400 hover:to-amber-300"
          >
            {t.startCta}
            <ArrowRight className="h-5 w-5" />
          </Link>
          <Link
            href="/network"
            className="inline-flex items-center gap-2 rounded-2xl border border-emerald-300 bg-white px-6 py-3.5 text-base font-semibold text-emerald-900 shadow-sm transition hover:bg-amber-50"
          >
            Explore Mentors & Peers
          </Link>
        </div>
      </section>

      <section className="space-y-4">
        <h2 className="text-xl font-bold text-slate-900">How it works in 3 simple steps</h2>
        <div className="grid gap-5 md:grid-cols-3">
          {SIMPLE_STEPS.map(({ step, title, description, href, cta, badge, icon: Icon }) => (
            <div
              key={step}
              className="flex flex-col justify-between rounded-2xl border border-emerald-200 bg-white p-6 shadow-sm transition hover:-translate-y-0.5 hover:border-emerald-400 hover:shadow-md"
            >
              <div>
                <div className="flex items-center justify-between">
                  <span className={`rounded-full px-3 py-1 text-xs font-bold ${badge}`}>{step}</span>
                  <Icon className="h-5 w-5 text-emerald-600" />
                </div>
                <h3 className="mt-4 text-lg font-bold text-slate-900">{title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">{description}</p>
              </div>
              <Link
                href={href}
                className="mt-5 inline-flex items-center gap-1.5 text-sm font-bold text-emerald-700 hover:text-emerald-600"
              >
                {cta}
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          ))}
        </div>
      </section>

      <section className="grid gap-5 md:grid-cols-2">
        {QUICK_TOOLS.map(({ icon: Icon, title, description, href, cta }) => (
          <div
            key={title}
            className="flex items-start gap-4 rounded-2xl border border-emerald-200 bg-white p-6 shadow-sm"
          >
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-800">
              <Icon className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-lg font-bold text-slate-900">{title}</h3>
              <p className="mt-1 text-sm text-slate-600">{description}</p>
              <Link
                href={href}
                className="mt-3 inline-flex items-center gap-1.5 text-sm font-bold text-emerald-700 hover:text-emerald-600"
              >
                {cta}
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </div>
        ))}
      </section>
    </div>
  );
}
