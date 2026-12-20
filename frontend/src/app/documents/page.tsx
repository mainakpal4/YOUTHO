"use client";

import { ChangeEvent, FormEvent, useEffect, useState } from "react";
import { Download, FileText, Trash2, UploadCloud } from "lucide-react";
import { getSupabase, isSupabaseConfigured } from "@/lib/supabase";
import { DocumentItem } from "@/lib/types";

export default function DocumentsPage() {
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState<DocumentItem["category"]>("certificate");
  const [file, setFile] = useState<File | null>(null);
  const [documents, setDocuments] = useState<DocumentItem[]>([]);
  const [uploading, setUploading] = useState(false);
  const [status, setStatus] = useState<string | null>(null);

  useEffect(() => {
    loadDocuments();
  }, []);

  async function loadDocuments() {
    const supabase = getSupabase();
    if (supabase) {
      const { data: authData } = await supabase.auth.getUser();
      if (authData.user) {
        const { data } = await supabase
          .from("documents")
          .select("*")
          .eq("user_id", authData.user.id)
          .order("created_at", { ascending: false });
        if (data) {
          setDocuments(data as DocumentItem[]);
          localStorage.setItem("youtho_documents", JSON.stringify(data));
          return;
        }
      }
    }

    const cached = localStorage.getItem("youtho_documents");
    if (cached) {
      try {
        setDocuments(JSON.parse(cached));
      } catch {
        // ignore
      }
    }
  }

  async function handleUpload(e: FormEvent) {
    e.preventDefault();
    if (!file) {
      setStatus("Please select a file first.");
      return;
    }

    setUploading(true);
    setStatus(null);
    const docTitle = title.trim() || file.name;

    try {
      const supabase = getSupabase();
      if (supabase) {
        const { data: authData } = await supabase.auth.getUser();
        if (authData.user) {
          const storagePath = `${authData.user.id}/${Date.now()}-${file.name}`;
          const { error: uploadErr } = await supabase.storage.from("documents").upload(storagePath, file);
          if (uploadErr) throw uploadErr;

          const { data: inserted, error: dbErr } = await supabase
            .from("documents")
            .insert({
              user_id: authData.user.id,
              title: docTitle,
              category,
              file_path: storagePath,
              file_name: file.name,
              mime_type: file.type,
              file_size: file.size,
            })
            .select()
            .single();

          if (dbErr) throw dbErr;
          const updated = [inserted as DocumentItem, ...documents];
          setDocuments(updated);
          localStorage.setItem("youtho_documents", JSON.stringify(updated));
          setTitle("");
          setFile(null);
          setStatus("Uploaded to Supabase Document Bank (+10 Success Score)!");
          return;
        }
      }

      const localDoc: DocumentItem = {
        id: `${Date.now()}`,
        title: docTitle,
        category,
        file_name: file.name,
        file_path: "",
        file_size: file.size,
        created_at: new Date().toISOString(),
      };
      const updated = [localDoc, ...documents];
      setDocuments(updated);
      localStorage.setItem("youtho_documents", JSON.stringify(updated));
      setTitle("");
      setFile(null);
      setStatus("Saved locally in preview mode (+10 Success Score). Sign in with Supabase for cloud storage.");
    } catch (err) {
      setStatus(err instanceof Error ? err.message : "Upload failed.");
    } finally {
      setUploading(false);
    }
  }

  async function handleOpen(doc: DocumentItem) {
    const supabase = getSupabase();
    if (!supabase || !doc.file_path) return;
    const { data, error } = await supabase.storage.from("documents").createSignedUrl(doc.file_path, 60);
    if (!error && data?.signedUrl) {
      window.open(data.signedUrl, "_blank", "noopener,noreferrer");
    }
  }

  async function handleDelete(doc: DocumentItem) {
    const supabase = getSupabase();
    if (supabase && doc.file_path) {
      await supabase.storage.from("documents").remove([doc.file_path]);
      await supabase.from("documents").delete().eq("id", doc.id);
    }
    const updated = documents.filter((d) => d.id !== doc.id);
    setDocuments(updated);
    localStorage.setItem("youtho_documents", JSON.stringify(updated));
  }

  return (
    <div className="space-y-8">
      <div>
        <h1 className="flex items-center gap-2.5 text-2xl font-bold text-slate-900 md:text-3xl">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-lime-100 text-lime-800">
            <FileText className="h-6 w-6" />
          </span>
          Personal Document Bank
        </h1>
        <p className="mt-1.5 text-sm text-slate-600">
          Store certificates, resumes, transcripts, and project PDFs. Each document strengthens your AI assessment and
          adds +10 points to your Success-o-meter.
        </p>
      </div>

      <form
        onSubmit={handleUpload}
        className="grid gap-4 rounded-3xl border border-emerald-200 bg-white p-6 shadow-sm md:grid-cols-3"
      >
        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-700">Document Title</label>
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. AWS Cloud Practitioner Certificate"
            className="w-full rounded-xl border border-emerald-200 bg-emerald-50/30 px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-emerald-500 focus:bg-white"
          />
        </div>

        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-700">Category</label>
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value as DocumentItem["category"])}
            className="w-full rounded-xl border border-emerald-200 bg-emerald-50/30 px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-emerald-500 focus:bg-white"
          >
            <option value="certificate">Certificate</option>
            <option value="resume">Resume / CV</option>
            <option value="transcript">Transcript</option>
            <option value="project">Project Report</option>
            <option value="other">Other</option>
          </select>
        </div>

        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-700">Select File (PDF, PNG, JPG)</label>
          <input
            type="file"
            accept=".pdf,.png,.jpg,.jpeg,.doc,.docx"
            onChange={(e: ChangeEvent<HTMLInputElement>) => setFile(e.target.files?.[0] || null)}
            className="w-full rounded-xl border border-emerald-200 bg-emerald-50/30 px-3 py-2 text-xs text-slate-700"
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 md:col-span-3">
          <span className="text-xs text-slate-500">
            {isSupabaseConfigured
              ? "Cloud storage: Supabase private 'documents' bucket"
              : "Preview mode: stored in browser until Supabase env vars are added"}
          </span>
          <button
            type="submit"
            disabled={uploading}
            className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-emerald-500 to-lime-400 px-5 py-2.5 text-sm font-bold text-slate-950 shadow-sm hover:from-emerald-400 hover:to-amber-300 disabled:opacity-50"
          >
            <UploadCloud className="h-4 w-4" />
            {uploading ? "Uploading..." : "Upload Document"}
          </button>
        </div>

        {status && <p className="text-xs font-medium text-emerald-700 md:col-span-3">{status}</p>}
      </form>

      <div className="space-y-3">
        <h2 className="text-lg font-bold text-slate-900">Saved Documents ({documents.length})</h2>
        {documents.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-emerald-300 bg-white p-8 text-center text-sm text-slate-500">
            No documents uploaded yet. Upload your first certificate or resume above!
          </div>
        ) : (
          <div className="grid gap-3 md:grid-cols-2">
            {documents.map((doc) => (
              <div
                key={doc.id}
                className="flex items-center justify-between rounded-2xl border border-emerald-200 bg-white p-4 shadow-sm"
              >
                <div>
                  <span className="rounded-md bg-amber-100 px-2 py-0.5 text-[11px] font-semibold uppercase text-amber-900">
                    {doc.category}
                  </span>
                  <h3 className="mt-1.5 text-sm font-bold text-slate-900">{doc.title}</h3>
                  <p className="text-xs text-slate-500">{doc.file_name}</p>
                </div>

                <div className="flex items-center gap-2">
                  {doc.file_path && (
                    <button
                      type="button"
                      onClick={() => handleOpen(doc)}
                      title="Open file"
                      className="rounded-lg border border-emerald-200 p-2 text-emerald-700 hover:bg-emerald-50"
                    >
                      <Download className="h-4 w-4" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => handleDelete(doc)}
                    title="Delete document"
                    className="rounded-lg border border-red-200 p-2 text-red-600 hover:bg-red-50"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
