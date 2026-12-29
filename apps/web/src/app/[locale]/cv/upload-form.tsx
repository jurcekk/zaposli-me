"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { FileText, Lock, Sparkles, Upload } from "lucide-react";
import { AiLoader, useAiTask } from "@/components/ai-task";
import { ErrorNotice } from "@/components/error-notice";
import { celebrate } from "@/components/fx";
import { aiError, aiSteps, ParsePreviewView, ReviewPreviewView, type AiDict } from "@/components/ai-previews";
import type { Locale } from "@/i18n/config";
import type { ParsePreview, ReviewPreview } from "@/lib/ai/previews";
import { isTopScore } from "./score";

const MAX_BYTES = 10 * 1024 * 1024;
const TYPES: Record<string, "pdf" | "docx"> = {
  "application/pdf": "pdf",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx",
};

export type UploadLabels = {
  choose: string;
  hint: string;
  name: string;
  namePlaceholder: string;
  nameHint: string;
  submit: string;
  privacy: string;
  errors: Record<string, string>;
};

type UploadResult = { href: string; reviewed: boolean; overall?: number };

export function UploadForm({
  locale,
  labels,
  ai,
  categories,
}: {
  locale: Locale;
  labels: UploadLabels;
  ai: AiDict;
  categories: Record<string, string>;
}) {
  const router = useRouter();
  const [file, setFile] = useState<File | null>(null);
  const [title, setTitle] = useState(""); // in state: the loader takes the form's place
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { state, run, isShown } = useAiTask<UploadResult, ParsePreview | ReviewPreview>("cv-upload");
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

    // The server stores the file in data/uploads and returns its name; the AI task reads it from there
    const kind = /\.docx$/i.test(file.name) || TYPES[file.type] === "docx" ? "docx" : "pdf";
    const uploaded = await fetch("/api/uploads", {
      method: "POST",
      headers: { "Content-Type": kind === "pdf" ? "application/pdf" : Object.keys(TYPES)[1] },
      body: file,
    })
      .then((response) => response.json() as Promise<{ name?: string; error?: string }>)
      .catch(() => ({ name: undefined, error: "upload" }));
    setUploading(false);
    if (!uploaded.name) return setError(labels.errors[uploaded.error ?? "upload"] ?? labels.errors.upload);

    const result = await run({ upload: uploaded.name, title, locale });
    if (!result || !isShown()) return;
    if (isTopScore(result.overall)) celebrate();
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
      <label className="group flex cursor-pointer flex-col items-center gap-3 rounded-xl border border-dashed border-line-strong bg-canvas/60 p-8 text-center transition-colors hover:border-brand-400/60 hover:bg-brand-500/[0.04] has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-brand-400">
        <span
          aria-hidden
          className={`flex size-11 items-center justify-center rounded-lg ring-1 ring-inset transition-colors ${
            file ? "animate-pop bg-brand-500/15 text-brand-300 ring-brand-400/30" : "bg-white/[0.04] text-fg-muted ring-line group-hover:text-brand-300"
          }`}
        >
          {file ? <FileText className="size-5" strokeWidth={1.75} /> : <Upload className="size-5" strokeWidth={1.75} />}
        </span>
        <span className="max-w-full break-words font-medium text-fg">{file ? file.name : labels.choose}</span>
        {!file && <span className="text-sm text-fg-subtle">{labels.hint}</span>}
        <input
          type="file"
          accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
          className="sr-only"
          disabled={busy}
          onChange={(e) => choose(e.target.files?.[0] ?? null)}
        />
      </label>
      <label className="block space-y-1.5 text-sm">
        <span className="block font-medium text-fg">{labels.name}</span>
        <input
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          maxLength={120}
          placeholder={labels.namePlaceholder}
          className="field text-sm"
        />
        <span className="block text-xs text-fg-subtle">{labels.nameHint}</span>
      </label>
      <button type="submit" disabled={!file || busy} className="btn btn-primary w-full">
        <Sparkles aria-hidden />
        {labels.submit}
      </button>
      <p className="flex items-center justify-center gap-1.5 text-center text-xs text-fg-subtle">
        <Lock aria-hidden className="size-3.5 shrink-0" />
        {labels.privacy}
      </p>
      {shownError && <ErrorNotice>{shownError}</ErrorNotice>}
    </form>
  );
}
