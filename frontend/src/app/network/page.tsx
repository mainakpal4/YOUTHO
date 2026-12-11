"use client";

import { FormEvent, useEffect, useState } from "react";
import { Bot, Check, Copy, ExternalLink, Loader2, Search, Send, UserPlus, Users } from "lucide-react";
import { fetchNetworkMatches, sendCoachMessage } from "@/lib/api";
import { getSupabase } from "@/lib/supabase";
import { AssessmentResponse, MentorMatch, PeerMatch } from "@/lib/types";

export default function NetworkPage() {
  const [tab, setTab] = useState<"mentors" | "peers" | "coach">("mentors");
  const [targetCareer, setTargetCareer] = useState("AI / Machine Learning Engineer");
  const [education, setEducation] = useState("B.Tech Computer Science");
  const [skillsText, setSkillsText] = useState("Python, SQL, FastAPI");
  const [studentName, setStudentName] = useState("Student");

  const [mentors, setMentors] = useState<MentorMatch[]>([]);
  const [peers, setPeers] = useState<PeerMatch[]>([]);
  const [searchMode, setSearchMode] = useState("");
  const [loadingMatches, setLoadingMatches] = useState(false);
  const [copiedIdx, setCopiedIdx] = useState<number | null>(null);
  const [connectedIds, setConnectedIds] = useState<string[]>([]);

  // AI Career Coach state
  const [chatInput, setChatInput] = useState("");
  const [chatLoading, setChatLoading] = useState(false);
  const [messages, setMessages] = useState<{ role: "user" | "assistant"; content: string }[]>([
    {
      role: "assistant",
      content:
        "Hi! Ask me how to reach out to mentors on LinkedIn, close your skill gaps, or pick projects that stand out.",
    },
  ]);

  useEffect(() => {
    const savedConn = localStorage.getItem("youtho_connections");
    if (savedConn) {
      try {
        setConnectedIds(JSON.parse(savedConn));
      } catch {
        // ignore
      }
    }

    const savedProfile = localStorage.getItem("youtho_profile");
    if (savedProfile) {
      try {
        const p = JSON.parse(savedProfile);
        if (p.education) setEducation(p.education);
        if (p.skills?.length) setSkillsText(p.skills.join(", "));
        if (p.full_name) setStudentName(p.full_name);
      } catch {
        // ignore
      }
    }

    const savedAssessment = localStorage.getItem("youtho_latest_assessment");
    if (savedAssessment) {
      try {
        const a: AssessmentResponse = JSON.parse(savedAssessment);
        if (a.recommendations?.[0]?.title) setTargetCareer(a.recommendations[0].title);
        if (a.mentors?.length) setMentors(a.mentors);
        if (a.peers?.length) setPeers(a.peers);
      } catch {
        // ignore
      }
    }
  }, []);

  async function handleSearch(e?: FormEvent) {
    if (e) e.preventDefault();
    setLoadingMatches(true);
    try {
      const skills = skillsText
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      const data = await fetchNetworkMatches({
        education,
        skills,
        interests: [],
        target_career: targetCareer,
        full_name: studentName,
      });
      setMentors(data.mentors);
      setPeers(data.peers);
      setSearchMode(data.search_mode);
    } finally {
      setLoadingMatches(false);
    }
  }

  function handleCopy(msg: string, idx: number) {
    navigator.clipboard.writeText(msg);
    setCopiedIdx(idx);
    setTimeout(() => setCopiedIdx(null), 1500);
  }

  async function handleConnectPeer(peer: PeerMatch) {
    if (connectedIds.includes(peer.id)) return;
    const updated = [...connectedIds, peer.id];
    setConnectedIds(updated);
    localStorage.setItem("youtho_connections", JSON.stringify(updated));

    const supabase = getSupabase();
    if (supabase) {
      const { data } = await supabase.auth.getUser();
      const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
      if (data.user && uuidPattern.test(peer.id)) {
        await supabase.from("connections").insert({
          requester_id: data.user.id,
          recipient_id: peer.id,
          intro_message: `Hi ${peer.full_name}, we share interests in ${targetCareer}!`,
        });
      }
    }
  }

  async function handleChatSend(e: FormEvent) {
    e.preventDefault();
    const text = chatInput.trim();
    if (!text) return;

    const nextHistory = [...messages, { role: "user" as const, content: text }];
    setMessages(nextHistory);
    setChatInput("");
    setChatLoading(true);

    try {
      const resp = await sendCoachMessage({
        message: text,
        student_context: `Student: ${studentName}, Education: ${education}, Skills: ${skillsText}, Target Career: ${targetCareer}`,
        history: nextHistory,
      });
      setMessages([...nextHistory, { role: "assistant", content: resp.reply }]);
    } catch {
      setMessages([
        ...nextHistory,
        { role: "assistant", content: "Could not reach the AI backend on port 8000." },
      ]);
    } finally {
      setChatLoading(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-bold text-white md:text-3xl">
          <Users className="h-7 w-7 text-emerald-400" />
          Peers & Mentor Discovery
        </h1>
        <p className="mt-1 text-sm text-slate-400">
          Find students with similar aspirations on YOUTHO and professionals on LinkedIn who started from a similar
          background.
        </p>
      </div>

      <form
        onSubmit={handleSearch}
        className="grid gap-3 rounded-2xl border border-slate-800 bg-[#101714] p-4 md:grid-cols-4"
      >
        <input
          value={targetCareer}
          onChange={(e) => setTargetCareer(e.target.value)}
          placeholder="Target Career"
          className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white outline-none focus:border-emerald-500"
        />
        <input
          value={education}
          onChange={(e) => setEducation(e.target.value)}
          placeholder="Your Background / Degree"
          className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white outline-none focus:border-emerald-500"
        />
        <input
          value={skillsText}
          onChange={(e) => setSkillsText(e.target.value)}
          placeholder="Skills (comma separated)"
          className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white outline-none focus:border-emerald-500"
        />
        <button
          type="submit"
          disabled={loadingMatches}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-50"
        >
          {loadingMatches ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
          Find Matches
        </button>
      </form>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-xl border border-slate-800 bg-[#101714] p-1">
          <button
            onClick={() => setTab("mentors")}
            className={`rounded-lg px-4 py-1.5 text-sm font-medium ${
              tab === "mentors" ? "bg-emerald-500 text-slate-950" : "text-slate-300 hover:text-white"
            }`}
          >
            LinkedIn & Alumni Mentors ({mentors.length})
          </button>
          <button
            onClick={() => setTab("peers")}
            className={`rounded-lg px-4 py-1.5 text-sm font-medium ${
              tab === "peers" ? "bg-emerald-500 text-slate-950" : "text-slate-300 hover:text-white"
            }`}
          >
            Similar Peers ({peers.length})
          </button>
          <button
            onClick={() => setTab("coach")}
            className={`rounded-lg px-4 py-1.5 text-sm font-medium ${
              tab === "coach" ? "bg-emerald-500 text-slate-950" : "text-slate-300 hover:text-white"
            }`}
          >
            AI Career Coach
          </button>
        </div>

        {searchMode && <span className="text-xs text-slate-400">Discovery mode: {searchMode}</span>}
      </div>

      {tab === "mentors" && (
        <div className="grid gap-4 md:grid-cols-2">
          {mentors.length === 0 && (
            <div className="rounded-2xl border border-slate-800 bg-[#101714] p-6 text-sm text-slate-400 md:col-span-2">
              Click <strong>Find Matches</strong> above (or complete the Career Assessment) to discover matching LinkedIn
              professionals and YOUTHO alumni mentors.
            </div>
          )}
          {mentors.map((mentor, idx) => (
            <div key={`${mentor.name}-${idx}`} className="flex flex-col justify-between rounded-2xl border border-slate-800 bg-[#101714] p-5">
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h2 className="text-lg font-semibold text-white">{mentor.name}</h2>
                    <p className="text-xs text-emerald-300">{mentor.headline}</p>
                  </div>
                  <span className="shrink-0 rounded-full border border-slate-700 px-2.5 py-0.5 text-[11px] text-slate-300">
                    {mentor.source === "linkedin_live"
                      ? "Live LinkedIn"
                      : mentor.source === "youtho_directory"
                        ? "YOUTHO Alumni"
                        : "LinkedIn Search"}
                  </span>
                </div>

                <p className="mt-2 text-xs text-slate-400">{mentor.background_similarity}</p>

                <div className="mt-4 rounded-xl border border-slate-800 bg-slate-950/80 p-3">
                  <div className="mb-1 flex items-center justify-between text-[11px] font-medium text-slate-400">
                    <span>AI-Drafted Outreach Message</span>
                    <button
                      type="button"
                      onClick={() => handleCopy(mentor.outreach_message, idx)}
                      className="inline-flex items-center gap-1 text-emerald-400 hover:text-emerald-300"
                    >
                      {copiedIdx === idx ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                      {copiedIdx === idx ? "Copied" : "Copy"}
                    </button>
                  </div>
                  <p className="text-xs leading-relaxed text-slate-200">{mentor.outreach_message}</p>
                </div>
              </div>

              <a
                href={mentor.linkedin_url}
                target="_blank"
                rel="noreferrer"
                className="mt-4 inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-500/15 py-2 text-xs font-semibold text-emerald-300 hover:bg-emerald-500 hover:text-slate-950"
              >
                Open LinkedIn Profile / Search
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            </div>
          ))}
        </div>
      )}

      {tab === "peers" && (
        <div className="grid gap-4 md:grid-cols-2">
          {peers.length === 0 && (
            <div className="rounded-2xl border border-slate-800 bg-[#101714] p-6 text-sm text-slate-400 md:col-span-2">
              Click <strong>Find Matches</strong> above to match with students sharing your background and career path.
            </div>
          )}
          {peers.map((peer) => {
            const isConnected = connectedIds.includes(peer.id);
            return (
              <div key={peer.id} className="flex flex-col justify-between rounded-2xl border border-slate-800 bg-[#101714] p-5">
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h2 className="text-lg font-semibold text-white">{peer.full_name}</h2>
                      <p className="text-xs text-slate-400">
                        {peer.starting_background} · {peer.company_or_college}
                      </p>
                    </div>
                    <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-xs font-semibold text-emerald-300">
                      {peer.similarity_score}% Match
                    </span>
                  </div>

                  <p className="mt-2 text-xs font-medium text-emerald-400">{peer.match_reason}</p>
                  <p className="mt-2 text-xs leading-relaxed text-slate-300">{peer.bio}</p>

                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {peer.skills.map((skill) => (
                      <span key={skill} className="rounded-md bg-slate-800 px-2 py-0.5 text-[11px] text-slate-300">
                        {skill}
                      </span>
                    ))}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => handleConnectPeer(peer)}
                  className={`mt-4 inline-flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-semibold ${
                    isConnected
                      ? "border border-emerald-700 bg-emerald-950/50 text-emerald-300"
                      : "bg-emerald-500 text-slate-950 hover:bg-emerald-400"
                  }`}
                >
                  {isConnected ? <Check className="h-3.5 w-3.5" /> : <UserPlus className="h-3.5 w-3.5" />}
                  {isConnected ? "Connected on YOUTHO" : "Connect with Peer"}
                </button>
              </div>
            );
          })}
        </div>
      )}

      {tab === "coach" && (
        <div className="rounded-2xl border border-slate-800 bg-[#101714] p-5">
          <div className="mb-4 flex items-center gap-2 text-emerald-400">
            <Bot className="h-5 w-5" />
            <h2 className="font-semibold text-white">YOUTHO AI Career Coach</h2>
          </div>

          <div className="h-80 space-y-3 overflow-y-auto rounded-xl border border-slate-800 bg-slate-950 p-4">
            {messages.map((m, idx) => (
              <div
                key={idx}
                className={`max-w-[85%] rounded-xl px-3.5 py-2.5 text-sm whitespace-pre-wrap ${
                  m.role === "user"
                    ? "ml-auto bg-emerald-500 text-slate-950"
                    : "bg-slate-800 text-slate-100"
                }`}
              >
                {m.content}
              </div>
            ))}
            {chatLoading && <div className="text-xs text-slate-400">Thinking...</div>}
          </div>

          <form onSubmit={handleChatSend} className="mt-3 flex gap-2">
            <input
              value={chatInput}
              onChange={(e) => setChatInput(e.target.value)}
              placeholder="Ask about projects, interviews, or reaching out to mentors..."
              className="flex-1 rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white outline-none focus:border-emerald-500"
            />
            <button
              type="submit"
              disabled={chatLoading}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2.5 text-sm font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-50"
            >
              <Send className="h-4 w-4" />
              Send
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
