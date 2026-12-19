"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { ClipboardList, FileText, Link2, Sparkles } from "lucide-react";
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
      className="ai-card space-y-5 p-5 sm:p-6"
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
        <span className="flex items-center gap-1.5 font-medium text-fg">
          <FileText aria-hidden className="size-4 text-fg-subtle" />
          {labels.cv}
        </span>
        <select name="resumeId" className={`${field} max-w-md`}>
          {resumes.map((resume) => (
            <option key={resume.id} value={resume.id}>
              {resume.title}
            </option>
          ))}
        </select>
      </label>
      <label className="block space-y-1.5 text-sm">
        <span className="flex items-center gap-1.5 font-medium text-fg">
          <ClipboardList aria-hidden className="size-4 text-fg-subtle" />
          {labels.text}
        </span>
        <textarea name="text" rows={10} maxLength={30_000} placeholder={labels.textPlaceholder} className={field} />
      </label>
      <div className="flex items-center gap-3 text-xs text-fg-subtle">
        <span className="h-px flex-1 bg-line" />
        {labels.or}
        <span className="h-px flex-1 bg-line" />
      </div>
      <label className="block space-y-1.5 text-sm">
        <span className="flex items-center gap-1.5 font-medium text-fg">
          <Link2 aria-hidden className="size-4 text-fg-subtle" />
          {labels.url}
        </span>
        <input name="url" type="url" placeholder={labels.urlPlaceholder} className={field} />
        <span className="block text-xs text-fg-subtle">{labels.urlHint}</span>
      </label>
      <button type="submit" className="btn btn-primary w-full sm:w-auto">
        <Sparkles aria-hidden />
        {labels.submit}
      </button>
      {state.status === "error" && (
        <p role="alert" className="rounded-lg border border-rose-400/30 bg-rose-500/[0.08] px-4 py-3 text-sm text-rose-200">
          {aiError(ai, labels.errors, state.error)}
        </p>
      )}
    </form>
  );
}
