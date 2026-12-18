"use client";

import { useState, useTransition } from "react";
import type { Locale } from "@/i18n/config";
import { createClient } from "@/lib/supabase/browser";
import { processUploadedResume, type ResumeActionError } from "./actions";

const MAX_BYTES = 10 * 1024 * 1024;
const TYPES: Record<string, "pdf" | "docx"> = {
  "application/pdf": "pdf",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx",
};

export type UploadLabels = {
  choose: string;
  submit: string;
  consent: string;
  uploading: string;
  processing: string;
  errors: Record<ResumeActionError | "upload", string>;
};

export function UploadForm({
  userId,
  locale,
  needsConsent,
  disabled,
  labels,
}: {
  userId: string;
  locale: Locale;
  needsConsent: boolean;
  disabled: boolean;
  labels: UploadLabels;
}) {
  const [file, setFile] = useState<File | null>(null);
  const [consent, setConsent] = useState(!needsConsent);
  const [stage, setStage] = useState<"idle" | "uploading" | "processing">("idle");
  const [error, setError] = useState<string | null>(null);
  const [, startTransition] = useTransition();
  const busy = stage !== "idle";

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
    if (!consent) return setError(labels.errors.consent);
    setError(null);
    setStage("uploading");

    // The file goes straight to the user's private storage folder; the server only gets its path
    const kind = /\.docx$/i.test(file.name) || TYPES[file.type] === "docx" ? "docx" : "pdf";
    const path = `${userId}/${crypto.randomUUID()}.${kind}`;
    const { error: uploadError } = await createClient()
      .storage.from("resumes")
      .upload(path, file, { contentType: kind === "pdf" ? "application/pdf" : Object.keys(TYPES)[1], upsert: false });
    if (uploadError) {
      setStage("idle");
      return setError(labels.errors.upload);
    }

    setStage("processing");
    startTransition(async () => {
      const result = await processUploadedResume({ path, consent, locale });
      // Success redirects to the review; only failures come back
      if (result?.error) {
        setStage("idle");
        setError(labels.errors[result.error]);
      }
    });
  }

  return (
    <form onSubmit={submit} className="space-y-3">
      <label className="flex cursor-pointer flex-col items-center gap-2 rounded-lg border-2 border-dashed border-slate-300 bg-slate-50 p-6 text-center text-sm hover:border-indigo-400">
        <span className="font-medium text-indigo-700">{file ? file.name : labels.choose}</span>
        <input
          type="file"
          accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
          className="sr-only"
          disabled={busy || disabled}
          onChange={(e) => choose(e.target.files?.[0] ?? null)}
        />
      </label>
      {needsConsent && (
        <label className="flex items-start gap-2 text-xs text-slate-600">
          <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} disabled={busy} className="mt-0.5" />
          <span>{labels.consent}</span>
        </label>
      )}
      <button
        type="submit"
        disabled={!file || busy || disabled}
        className="w-full rounded-md bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-50"
      >
        {stage === "uploading" ? labels.uploading : stage === "processing" ? labels.processing : labels.submit}
      </button>
      {busy && (
        <div className="h-1 overflow-hidden rounded bg-indigo-100" aria-hidden>
          <div className="h-full w-1/3 animate-pulse rounded bg-indigo-500" />
        </div>
      )}
      {error && (
        <p role="alert" className="text-sm text-red-700">
          {error}
        </p>
      )}
    </form>
  );
}
