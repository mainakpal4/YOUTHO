"use client";

import { FormEvent, useEffect, useState } from "react";
import {
  Bot,
  Check,
  Copy,
  ExternalLink,
  Loader2,
  Mic,
  Search,
  Send,
  UserPlus,
  Users,
  Volume2,
} from "lucide-react";
import { fetchNetworkMatches, sendCoachMessage } from "@/lib/api";
import { useLanguage } from "@/lib/language";
import { getSupabase } from "@/lib/supabase";
import { AssessmentResponse, MentorMatch, PeerMatch } from "@/lib/types";

type SpeechRecognitionCtor = new () => {
  lang: string;
  interimResults: boolean;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
};

export default function NetworkPage() {
  const { language } = useLanguage();
  const [tab, setTab] = useState<"mentors" | "peers" | "coach">("mentors");
  const [targetCareer, setTargetCareer] = useState("AI / Machine Learning Engineer");
  const [education, setEducation] = useState("College Student");
  const [skillsText, setSkillsText] = useState("Python, Communication");
  const [studentName, setStudentName] = useState("Friend");

  const [mentors, setMentors] = useState<MentorMatch[]>([]);
  const [peers, setPeers] = useState<PeerMatch[]>([]);
  const [loadingMatches, setLoadingMatches] = useState(false);
  const [matchError, setMatchError] = useState<string | null>(null);
  const [copiedIdx, setCopiedIdx] = useState<number | null>(null);
  const [connectedIds, setConnectedIds] = useState<string[]>([]);

  const [chatInput, setChatInput] = useState("");
  const [chatLoading, setChatLoading] = useState(false);
  const [listening, setListening] = useState(false);
  const [messages, setMessages] = useState<{ role: "user" | "assistant"; content: string }[]>([
    {
      role: "assistant",
      content:
        "Hi! Ask me anything—like what skills to learn first, how to message someone on LinkedIn, or which projects to build. You can also tap the mic button to speak!",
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
    setMatchError(null);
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
        language: language.aiName,
      });
      setMentors(data.mentors);
      setPeers(data.peers);
    } catch (err) {
      setMatchError(err instanceof Error ? err.message : "Could not load mentors right now.");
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

  function speakText(text: string) {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = language.speechLang;
    utterance.rate = 1;
    window.speechSynthesis.speak(utterance);
  }

  function startVoiceInput() {
    if (typeof window === "undefined") return;
    const win = window as unknown as {
      SpeechRecognition?: SpeechRecognitionCtor;
      webkitSpeechRecognition?: SpeechRecognitionCtor;
    };
    const Rec = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!Rec) {
      alert("Voice typing is supported in Chrome or Edge browsers.");
      return;
    }
    const recognition = new Rec();
    recognition.lang = language.speechLang;
    recognition.interimResults = false;
    setListening(true);
    recognition.onresult = (event) => {
      const transcript = event.results[0]?.[0]?.transcript || "";
      setChatInput((prev) => (prev ? `${prev} ${transcript}` : transcript));
    };
    recognition.onerror = () => setListening(false);
    recognition.onend = () => setListening(false);
    recognition.start();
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
        language: language.aiName,
      });
      setMessages([...nextHistory, { role: "assistant", content: resp.reply }]);
    } catch (err) {
      setMessages([
        ...nextHistory,
        {
          role: "assistant",
          content: err instanceof Error ? err.message : "Could not reach your career guide right now.",
        },
      ]);
    } finally {
      setChatLoading(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="flex items-center gap-2.5 text-2xl font-bold text-slate-900 md:text-3xl">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-100 text-amber-800">
            <Users className="h-6 w-6" />
          </span>
          Mentors & Peers
        </h1>
        <p className="mt-1.5 text-sm text-slate-600">
          Find professionals on LinkedIn, ADPList & Topmate to ask for advice, or connect with students on the same path.
        </p>
      </div>

      <form
        onSubmit={handleSearch}
        className="grid gap-3 rounded-2xl border border-emerald-200 bg-white p-4 shadow-sm md:grid-cols-4"
      >
        <input
          value={targetCareer}
          onChange={(e) => setTargetCareer(e.target.value)}
          placeholder="Career you want (e.g. Data Analyst)"
          className="rounded-xl border border-emerald-200 bg-emerald-50/30 px-3 py-2 text-sm text-slate-900 outline-none focus:border-emerald-500 focus:bg-white"
        />
        <input
          value={education}
          onChange={(e) => setEducation(e.target.value)}
          placeholder="Your Background / Degree"
          className="rounded-xl border border-emerald-200 bg-emerald-50/30 px-3 py-2 text-sm text-slate-900 outline-none focus:border-emerald-500 focus:bg-white"
        />
        <input
          value={skillsText}
          onChange={(e) => setSkillsText(e.target.value)}
          placeholder="Your skills"
          className="rounded-xl border border-emerald-200 bg-emerald-50/30 px-3 py-2 text-sm text-slate-900 outline-none focus:border-emerald-500 focus:bg-white"
        />
        <button
          type="submit"
          disabled={loadingMatches}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-500 to-lime-400 px-4 py-2 text-sm font-bold text-slate-950 shadow-sm hover:from-emerald-400 hover:to-amber-300 disabled:opacity-50"
        >
          {loadingMatches ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
          Find People
        </button>
      </form>

      {matchError && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700">{matchError}</div>
      )}

      <div className="inline-flex flex-wrap rounded-xl border border-emerald-200 bg-white p-1 shadow-sm">
        <button
          onClick={() => setTab("mentors")}
          className={`rounded-lg px-4 py-1.5 text-sm font-semibold transition ${
            tab === "mentors"
              ? "bg-emerald-100 text-emerald-900"
              : "text-slate-600 hover:bg-amber-50 hover:text-slate-900"
          }`}
        >
          Mentors Across Platforms ({mentors.length})
        </button>
        <button
          onClick={() => setTab("peers")}
          className={`rounded-lg px-4 py-1.5 text-sm font-semibold transition ${
            tab === "peers"
              ? "bg-emerald-100 text-emerald-900"
              : "text-slate-600 hover:bg-amber-50 hover:text-slate-900"
          }`}
        >
          Similar Peers ({peers.length})
        </button>
        <button
          onClick={() => setTab("coach")}
          className={`rounded-lg px-4 py-1.5 text-sm font-semibold transition ${
            tab === "coach"
              ? "bg-amber-100 text-amber-900"
              : "text-slate-600 hover:bg-amber-50 hover:text-slate-900"
          }`}
        >
          Ask Career Counselor ({language.code.toUpperCase()})
        </button>
      </div>

      {tab === "mentors" && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-amber-200 bg-amber-50/70 px-4 py-3 text-xs font-medium text-amber-900">
            How to connect: <strong>1)</strong> Tap <strong>Copy</strong> on the starter message &nbsp;→&nbsp;
            <strong>2)</strong> Click <strong>Open Profile</strong> &nbsp;→&nbsp;
            <strong>3)</strong> Paste and send a polite hello!
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            {mentors.length === 0 && (
              <div className="rounded-2xl border border-emerald-200 bg-white p-6 text-sm text-slate-600 shadow-sm md:col-span-2">
                Tap <strong>Find People</strong> above (or finish the Career Finder) to see real people on LinkedIn,
                ADPList, and Topmate you can consult.
              </div>
            )}
            {mentors.map((mentor, idx) => (
              <div
                key={`${mentor.name}-${idx}`}
                className="flex flex-col justify-between rounded-2xl border border-emerald-200 bg-white p-5 shadow-sm"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h2 className="text-lg font-bold text-slate-900">{mentor.name}</h2>
                      <p className="text-xs font-medium text-emerald-700">{mentor.headline}</p>
                    </div>
                    <span className="shrink-0 rounded-full border border-amber-300 bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold text-amber-900">
                      {mentor.platform || "LinkedIn"}
                    </span>
                  </div>

                  <p className="mt-2 text-xs text-slate-600">{mentor.background_similarity}</p>

                  <div className="mt-4 rounded-xl border border-emerald-100 bg-emerald-50/50 p-3">
                    <div className="mb-1 flex items-center justify-between text-[11px] font-semibold text-slate-600">
                      <span>Ready-to-Send Intro Message</span>
                      <button
                        type="button"
                        onClick={() => handleCopy(mentor.outreach_message, idx)}
                        className="inline-flex items-center gap-1 font-bold text-emerald-700 hover:text-emerald-600"
                      >
                        {copiedIdx === idx ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                        {copiedIdx === idx ? "Copied!" : "Copy"}
                      </button>
                    </div>
                    <p className="text-xs leading-relaxed text-slate-800">{mentor.outreach_message}</p>
                  </div>
                </div>

                <a
                  href={mentor.linkedin_url}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-4 inline-flex items-center justify-center gap-1.5 rounded-xl border border-emerald-300 bg-emerald-50 py-2.5 text-xs font-bold text-emerald-900 transition hover:bg-gradient-to-r hover:from-emerald-500 hover:to-lime-400 hover:text-slate-950"
                >
                  Open {mentor.platform || "LinkedIn"} Profile
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === "peers" && (
        <div className="grid gap-4 md:grid-cols-2">
          {peers.length === 0 && (
            <div className="rounded-2xl border border-emerald-200 bg-white p-6 text-sm text-slate-600 shadow-sm md:col-span-2">
              Tap <strong>Find People</strong> above to match with students sharing your background and career path.
            </div>
          )}
          {peers.map((peer) => {
            const isConnected = connectedIds.includes(peer.id);
            return (
              <div
                key={peer.id}
                className="flex flex-col justify-between rounded-2xl border border-emerald-200 bg-white p-5 shadow-sm"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h2 className="text-lg font-bold text-slate-900">{peer.full_name}</h2>
                      <p className="text-xs text-slate-600">
                        {peer.starting_background} · {peer.company_or_college}
                      </p>
                    </div>
                    <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-bold text-amber-900">
                      {peer.similarity_score}% Match
                    </span>
                  </div>

                  <p className="mt-2 text-xs font-semibold text-emerald-700">{peer.match_reason}</p>
                  <p className="mt-2 text-xs leading-relaxed text-slate-600">{peer.bio}</p>

                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {peer.skills.map((skill) => (
                      <span
                        key={skill}
                        className="rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-900"
                      >
                        {skill}
                      </span>
                    ))}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => handleConnectPeer(peer)}
                  className={`mt-4 inline-flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-bold transition ${
                    isConnected
                      ? "border border-emerald-300 bg-emerald-50 text-emerald-800"
                      : "bg-gradient-to-r from-emerald-500 to-lime-400 text-slate-950 hover:from-emerald-400 hover:to-amber-300"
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
        <div className="rounded-2xl border border-emerald-200 bg-white p-5 shadow-sm">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-emerald-700">
              <Bot className="h-5 w-5" />
              <h2 className="font-bold text-slate-900">YOUTHO Career Counselor ({language.label})</h2>
            </div>
            <span className="text-xs text-slate-500">Tap the mic to speak, or tap Listen on any reply.</span>
          </div>

          <div className="h-80 space-y-3 overflow-y-auto rounded-xl border border-emerald-100 bg-emerald-50/40 p-4">
            {messages.map((m, idx) => (
              <div
                key={idx}
                className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-sm whitespace-pre-wrap shadow-sm ${
                  m.role === "user"
                    ? "ml-auto bg-gradient-to-r from-emerald-500 to-lime-400 font-medium text-slate-950"
                    : "border border-emerald-100 bg-white text-slate-800"
                }`}
              >
                <div>{m.content}</div>
                {m.role === "assistant" && (
                  <button
                    type="button"
                    onClick={() => speakText(m.content)}
                    className="mt-2 inline-flex items-center gap-1 rounded-lg bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-900 hover:bg-amber-200"
                  >
                    <Volume2 className="h-3 w-3" />
                    Listen
                  </button>
                )}
              </div>
            ))}
            {chatLoading && <div className="text-xs text-slate-500">Thinking...</div>}
          </div>

          <form onSubmit={handleChatSend} className="mt-3 flex gap-2">
            <button
              type="button"
              onClick={startVoiceInput}
              title="Speak your question"
              className={`inline-flex items-center justify-center rounded-xl border px-3 py-2.5 text-sm font-semibold ${
                listening
                  ? "border-amber-400 bg-amber-100 text-amber-900"
                  : "border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-amber-50"
              }`}
            >
              <Mic className="h-4 w-4" />
            </button>
            <input
              value={chatInput}
              onChange={(e) => setChatInput(e.target.value)}
              placeholder={`Ask in ${language.aiName} (e.g., How do I start?)...`}
              className="flex-1 rounded-xl border border-emerald-200 bg-emerald-50/30 px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-emerald-500 focus:bg-white"
            />
            <button
              type="submit"
              disabled={chatLoading}
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-emerald-500 to-lime-400 px-4 py-2.5 text-sm font-bold text-slate-950 shadow-sm hover:from-emerald-400 hover:to-amber-300 disabled:opacity-50"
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
