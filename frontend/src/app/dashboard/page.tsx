"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Award, CheckSquare, FileText, LayoutDashboard, Square, Users } from "lucide-react";
import { getSupabase } from "@/lib/supabase";
import { DocumentItem, RoadmapTaskItem } from "@/lib/types";

export default function DashboardPage() {
  const [tasks, setTasks] = useState<RoadmapTaskItem[]>([]);
  const [docCount, setDocCount] = useState(0);
  const [connectionCount, setConnectionCount] = useState(0);
  const [hasAssessment, setHasAssessment] = useState(false);

  useEffect(() => {
    loadProgress();
  }, []);

  async function loadProgress() {
    const assessment = localStorage.getItem("youtho_latest_assessment");
    setHasAssessment(Boolean(assessment));

    const localTasks = localStorage.getItem("youtho_roadmap_tasks");
    if (localTasks) {
      try {
        setTasks(JSON.parse(localTasks));
      } catch {
        // ignore
      }
    }

    const localDocs = localStorage.getItem("youtho_documents");
    if (localDocs) {
      try {
        setDocCount((JSON.parse(localDocs) as DocumentItem[]).length);
      } catch {
        // ignore
      }
    }

    const localConns = localStorage.getItem("youtho_connections");
    if (localConns) {
      try {
        setConnectionCount((JSON.parse(localConns) as string[]).length);
      } catch {
        // ignore
      }
    }

    const supabase = getSupabase();
    if (supabase) {
      const { data: authData } = await supabase.auth.getUser();
      if (authData.user) {
        const [{ data: dbTasks }, { data: dbDocs }, { data: dbConns }, { data: dbAssess }] = await Promise.all([
          supabase.from("roadmap_tasks").select("*").eq("user_id", authData.user.id),
          supabase.from("documents").select("id").eq("user_id", authData.user.id),
          supabase.from("connections").select("id").eq("requester_id", authData.user.id),
          supabase.from("assessments").select("id").eq("user_id", authData.user.id).limit(1),
        ]);
        if (dbTasks && dbTasks.length > 0) setTasks(dbTasks as RoadmapTaskItem[]);
        if (dbDocs) setDocCount(dbDocs.length);
        if (dbConns) setConnectionCount(dbConns.length);
        if (dbAssess && dbAssess.length > 0) setHasAssessment(true);
      }
    }
  }

  async function toggleTask(task: RoadmapTaskItem) {
    const updated = tasks.map((t) => (t.id === task.id ? { ...t, completed: !t.completed } : t));
    setTasks(updated);
    localStorage.setItem("youtho_roadmap_tasks", JSON.stringify(updated));

    const supabase = getSupabase();
    if (supabase) {
      const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
      if (uuidPattern.test(task.id)) {
        await supabase.from("roadmap_tasks").update({ completed: !task.completed }).eq("id", task.id);
      }
    }
  }

  const completedCount = tasks.filter((t) => t.completed).length;
  const roadmapPct = tasks.length > 0 ? Math.round((completedCount / tasks.length) * 100) : 0;
  const successScore =
    (hasAssessment ? 25 : 0) + docCount * 10 + completedCount * 15 + connectionCount * 10;

  return (
    <div className="space-y-8">
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-bold text-white md:text-3xl">
          <LayoutDashboard className="h-7 w-7 text-emerald-400" />
          Progress & Success-o-meter
        </h1>
        <p className="mt-1 text-sm text-slate-400">
          Track your active career roadmap, uploaded credentials, and peer connections.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-emerald-800/60 bg-emerald-950/30 p-5">
          <div className="flex items-center justify-between text-emerald-300">
            <span className="text-xs font-medium uppercase">Success-o-meter</span>
            <Award className="h-5 w-5" />
          </div>
          <div className="mt-2 text-3xl font-bold text-white">{successScore} pts</div>
          <p className="mt-1 text-xs text-slate-400">Assessment + Docs + Milestones + Peers</p>
        </div>

        <div className="rounded-2xl border border-slate-800 bg-[#101714] p-5">
          <div className="flex items-center justify-between text-slate-400">
            <span className="text-xs font-medium uppercase">Roadmap Completion</span>
            <CheckSquare className="h-5 w-5 text-emerald-400" />
          </div>
          <div className="mt-2 text-3xl font-bold text-white">{roadmapPct}%</div>
          <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-800">
            <div className="h-full bg-emerald-500 transition-all" style={{ width: `${roadmapPct}%` }} />
          </div>
        </div>

        <div className="rounded-2xl border border-slate-800 bg-[#101714] p-5">
          <div className="flex items-center justify-between text-slate-400">
            <span className="text-xs font-medium uppercase">Document Bank</span>
            <FileText className="h-5 w-5 text-emerald-400" />
          </div>
          <div className="mt-2 text-3xl font-bold text-white">{docCount}</div>
          <Link href="/documents" className="mt-1 inline-block text-xs text-emerald-400 hover:underline">
            Upload certificates →
          </Link>
        </div>

        <div className="rounded-2xl border border-slate-800 bg-[#101714] p-5">
          <div className="flex items-center justify-between text-slate-400">
            <span className="text-xs font-medium uppercase">Peer Connections</span>
            <Users className="h-5 w-5 text-emerald-400" />
          </div>
          <div className="mt-2 text-3xl font-bold text-white">{connectionCount}</div>
          <Link href="/network" className="mt-1 inline-block text-xs text-emerald-400 hover:underline">
            Find similar peers →
          </Link>
        </div>
      </div>

      <div className="rounded-2xl border border-slate-800 bg-[#101714] p-6">
        <h2 className="text-lg font-semibold text-white">Your Career Roadmap Checklist</h2>
        {tasks.length === 0 ? (
          <div className="mt-4 rounded-xl border border-dashed border-slate-800 p-6 text-sm text-slate-400">
            No roadmap adopted yet.{" "}
            <Link href="/assessment" className="font-semibold text-emerald-400 hover:underline">
              Run your AI Career Assessment
            </Link>{" "}
            and click <strong>Adopt This Roadmap</strong> on your top match!
          </div>
        ) : (
          <div className="mt-4 space-y-2.5">
            {tasks.map((task) => (
              <button
                key={task.id}
                type="button"
                onClick={() => toggleTask(task)}
                className="flex w-full items-center justify-between rounded-xl border border-slate-800 bg-slate-950/70 px-4 py-3 text-left transition hover:border-emerald-700"
              >
                <div className="flex items-center gap-3">
                  {task.completed ? (
                    <CheckSquare className="h-5 w-5 shrink-0 text-emerald-400" />
                  ) : (
                    <Square className="h-5 w-5 shrink-0 text-slate-500" />
                  )}
                  <div>
                    <div className={`text-sm font-medium ${task.completed ? "text-slate-500 line-through" : "text-white"}`}>
                      {task.title}
                    </div>
                    <div className="text-[11px] text-emerald-400/80">
                      {task.career_title} · {task.category}
                    </div>
                  </div>
                </div>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
