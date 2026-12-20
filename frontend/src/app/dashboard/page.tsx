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
  const successScore = (hasAssessment ? 25 : 0) + docCount * 10 + completedCount * 15 + connectionCount * 10;

  return (
    <div className="space-y-8">
      <div>
        <h1 className="flex items-center gap-2.5 text-2xl font-bold text-slate-900 md:text-3xl">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-100 text-amber-800">
            <LayoutDashboard className="h-6 w-6" />
          </span>
          Progress & Success-o-meter
        </h1>
        <p className="mt-1.5 text-sm text-slate-600">
          Track your active career roadmap, uploaded credentials, and peer connections.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-amber-300 bg-gradient-to-br from-amber-100 via-yellow-50 to-emerald-50 p-5 shadow-sm">
          <div className="flex items-center justify-between text-amber-900">
            <span className="text-xs font-bold uppercase">Success-o-meter</span>
            <Award className="h-5 w-5 text-emerald-700" />
          </div>
          <div className="mt-2 text-3xl font-extrabold text-slate-900">{successScore} pts</div>
          <p className="mt-1 text-xs text-slate-600">Assessment + Docs + Milestones + Peers</p>
        </div>

        <div className="rounded-2xl border border-emerald-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-bold uppercase">Roadmap Completion</span>
            <CheckSquare className="h-5 w-5 text-emerald-600" />
          </div>
          <div className="mt-2 text-3xl font-extrabold text-slate-900">{roadmapPct}%</div>
          <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-emerald-100">
            <div
              className="h-full bg-gradient-to-r from-emerald-500 to-amber-400 transition-all"
              style={{ width: `${roadmapPct}%` }}
            />
          </div>
        </div>

        <div className="rounded-2xl border border-emerald-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-bold uppercase">Document Bank</span>
            <FileText className="h-5 w-5 text-emerald-600" />
          </div>
          <div className="mt-2 text-3xl font-extrabold text-slate-900">{docCount}</div>
          <Link href="/documents" className="mt-1 inline-block text-xs font-semibold text-emerald-700 hover:underline">
            Upload certificates →
          </Link>
        </div>

        <div className="rounded-2xl border border-emerald-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-bold uppercase">Peer Connections</span>
            <Users className="h-5 w-5 text-emerald-600" />
          </div>
          <div className="mt-2 text-3xl font-extrabold text-slate-900">{connectionCount}</div>
          <Link href="/network" className="mt-1 inline-block text-xs font-semibold text-emerald-700 hover:underline">
            Find similar peers →
          </Link>
        </div>
      </div>

      <div className="rounded-2xl border border-emerald-200 bg-white p-6 shadow-sm">
        <h2 className="text-lg font-bold text-slate-900">Your Career Roadmap Checklist</h2>
        {tasks.length === 0 ? (
          <div className="mt-4 rounded-xl border border-dashed border-emerald-300 bg-emerald-50/40 p-6 text-sm text-slate-600">
            No roadmap adopted yet.{" "}
            <Link href="/assessment" className="font-bold text-emerald-700 hover:underline">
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
                className="flex w-full items-center justify-between rounded-xl border border-emerald-100 bg-emerald-50/30 px-4 py-3 text-left transition hover:border-emerald-300 hover:bg-amber-50/40"
              >
                <div className="flex items-center gap-3">
                  {task.completed ? (
                    <CheckSquare className="h-5 w-5 shrink-0 text-emerald-600" />
                  ) : (
                    <Square className="h-5 w-5 shrink-0 text-slate-400" />
                  )}
                  <div>
                    <div className={`text-sm font-semibold ${task.completed ? "text-slate-400 line-through" : "text-slate-900"}`}>
                      {task.title}
                    </div>
                    <div className="text-[11px] font-medium text-emerald-700">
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
