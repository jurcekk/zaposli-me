"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { AiLoader, useAiTask } from "@/components/ai-task";
import { aiError, aiSteps, ParsePreviewView, ReviewPreviewView, type AiDict } from "@/components/ai-previews";
import { celebrate } from "@/components/fx";
import type { Locale } from "@/i18n/config";
import type { ParsePreview, ReviewPreview } from "@/lib/ai/previews";
import { createClient } from "@/lib/supabase/browser";

const MAX_BYTES = 10 * 1024 * 1024;
const TYPES: Record<string, "pdf" | "docx"> = {
  "application/pdf": "pdf",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx",
};

export type UploadLabels = {
  choose: string;
  hint: string;
  submit: string;
  privacy: string;
  errors: Record<string, string>;
};

type UploadResult = { href: string; reviewed: boolean };

export function UploadForm({
  userId,
  locale,
  labels,
  ai,
  categories,
}: {
  userId: string;
  locale: Locale;
  labels: UploadLabels;
  ai: AiDict;
  categories: Record<string, string>;
}) {
  const router = useRouter();
  const [file, setFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { state, run } = useAiTask<UploadResult, ParsePreview | ReviewPreview>("cv-upload");
  const busy = uploading || state.status === "running" || state.status === "done";

  function choose(selected: File | null) {
    setError(null);
    if (!selected) return setFile(null);
    const kind = TYPES[selected.type] ?? (/\.docx$/i.test(selected.name) ? "docx" : /\.pdf$/i.test(selected.name) ? "pdf" : null);
    if (!kind) return setError(labels.errors.unsupported);
    if (selected.size > MAX_BYTES) return setError(labels.errors.too_large);
    setFile(selected);
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!file || busy) return;
    setError(null);
    setUploading(true);

    // The file goes straight to the user's private storage folder; the server only gets its path
    const kind = /\.docx$/i.test(file.name) || TYPES[file.type] === "docx" ? "docx" : "pdf";
    const path = `${userId}/${crypto.randomUUID()}.${kind}`;
    const { error: uploadError } = await createClient()
      .storage.from("resumes")
      .upload(path, file, { contentType: kind === "pdf" ? "application/pdf" : Object.keys(TYPES)[1], upsert: false });
    setUploading(false);
    if (uploadError) return setError(labels.errors.upload);

    const result = await run({ path, locale });
    if (!result) return;
    if (result.reviewed) celebrate();
    router.push(result.href);
  }

  const steps = aiSteps(ai, "cv-upload");
  if (uploading || state.status === "running") {
    const running = uploading
      ? { status: "running" as const, step: "upload", phase: "working" as const, progress: 0, partial: null }
      : state.status === "running"
        ? state
        : null;
    return running ? (
      <AiLoader state={running} steps={steps} phases={ai.phases}>
        {running.partial && running.step === "parse" && <ParsePreviewView data={running.partial as ParsePreview} ai={ai} />}
        {running.partial && running.step === "review" && (
          <ReviewPreviewView data={running.partial as ReviewPreview} ai={ai} categories={categories} />
        )}
      </AiLoader>
    ) : null;
  }

  const shownError = error ?? (state.status === "error" ? aiError(ai, labels.errors, state.error) : null);
  return (
    <form onSubmit={submit} className="space-y-4">
      <label className="group flex cursor-pointer flex-col items-center gap-2 rounded-3xl border-2 border-dashed border-brand-300 bg-brand-50/60 p-8 text-center transition-colors hover:border-brand-400 hover:bg-brand-50">
        <span aria-hidden className={`text-5xl ${file ? "animate-pop" : "animate-float"}`}>{file ? "📄" : "📤"}</span>
        <span className="text-lg font-extrabold text-brand-700">{file ? file.name : labels.choose}</span>
        {!file && <span className="text-sm font-semibold text-slate-500">{labels.hint}</span>}
        <input
          type="file"
          accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
          className="sr-only"
          disabled={busy}
          onChange={(e) => choose(e.target.files?.[0] ?? null)}
        />
      </label>
      <button type="submit" disabled={!file || busy} className="btn btn-ai w-full py-3.5 text-base">
        <span aria-hidden>✨</span>
        {labels.submit}
      </button>
      <p className="text-center text-xs font-semibold text-slate-400">🔒 {labels.privacy}</p>
      {shownError && (
        <p role="alert" className="rounded-2xl border-2 border-rose-200 bg-rose-50 px-4 py-3 text-sm font-bold text-rose-700">
          {shownError}
        </p>
      )}
    </form>
  );
}
