"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { aiError, aiSteps, AtsPreviewView, type AiDict } from "@/components/ai-previews";
import { AiLoader, useAiTask } from "@/components/ai-task";
import type { Locale } from "@/i18n/config";
import type { AtsPreview } from "@/lib/ai/previews";

type Labels = {
  cv: string;
  text: string;
  textPlaceholder: string;
  or: string;
  url: string;
  urlPlaceholder: string;
  urlHint: string;
  submit: string;
  errors: Record<string, string>;
};

/** A pasted posting (or its link) against one CV; the keywords appear as the AI finds them. */
export function AtsForm({ locale, resumes, labels, ai }: { locale: Locale; resumes: { id: string; title: string }[]; labels: Labels; ai: AiDict }) {
  const router = useRouter();
  const { state, run } = useAiTask<{ href: string }, AtsPreview>("ats");
  const [fetching, setFetching] = useState(false); // a link to fetch, not pasted text
  const field = "field text-sm";

  if (state.status === "running" || state.status === "done") {
    const running = state.status === "running" ? state : { status: "running" as const, step: "save", phase: "working" as const, progress: 1, partial: null };
    return (
      <AiLoader state={running} steps={aiSteps(ai, "ats").filter((step) => fetching || step.key !== "fetch")} phases={ai.phases}>
        {running.partial && (running.partial.keywords.length > 0 || running.partial.title) && <AtsPreviewView data={running.partial} ai={ai} />}
      </AiLoader>
    );
  }

  return (
    <form
      className="ai-card space-y-4 p-6"
      onSubmit={async (event) => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        setFetching(!String(form.get("text") ?? "").trim() && !!String(form.get("url") ?? "").trim());
        const result = await run({
          resumeId: String(form.get("resumeId")),
          text: String(form.get("text") ?? ""),
          url: String(form.get("url") ?? ""),
          locale,
        });
        if (result) router.push(result.href);
      }}
    >
      <label className="block space-y-1.5 text-sm">
        <span className="font-extrabold text-slate-700">📄 {labels.cv}</span>
        <select name="resumeId" className={`${field} max-w-md font-semibold`}>
          {resumes.map((resume) => (
            <option key={resume.id} value={resume.id}>
              {resume.title}
            </option>
          ))}
        </select>
      </label>
      <label className="block space-y-1.5 text-sm">
        <span className="font-extrabold text-slate-700">📋 {labels.text}</span>
        <textarea name="text" rows={10} maxLength={30_000} placeholder={labels.textPlaceholder} className={field} />
      </label>
      <div className="flex items-center gap-3 text-xs font-extrabold uppercase tracking-wide text-slate-400">
        <span className="h-0.5 flex-1 rounded bg-slate-100" />
        {labels.or}
        <span className="h-0.5 flex-1 rounded bg-slate-100" />
      </div>
      <label className="block space-y-1.5 text-sm">
        <span className="font-extrabold text-slate-700">🔗 {labels.url}</span>
        <input name="url" type="url" placeholder={labels.urlPlaceholder} className={field} />
        <span className="block text-xs font-semibold text-slate-500">{labels.urlHint}</span>
      </label>
      <button type="submit" className="btn btn-ai w-full py-3.5 text-base sm:w-auto">
        <span aria-hidden>✨</span>
        {labels.submit}
      </button>
      {state.status === "error" && (
        <p role="alert" className="rounded-2xl border-2 border-rose-200 bg-rose-50 px-4 py-3 text-sm font-bold text-rose-700">
          {aiError(ai, labels.errors, state.error)}
        </p>
      )}
    </form>
  );
}
