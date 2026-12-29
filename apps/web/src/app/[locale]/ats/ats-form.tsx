"use client";

import { useRouter } from "next/navigation";
import { useState, type SubmitEvent } from "react";
import { ClipboardList, FileText, Link2, Mail, ScanSearch, Sparkles } from "lucide-react";
import { aiError, aiSteps, AtsPreviewView, LetterPreviewView, type AiDict } from "@/components/ai-previews";
import { AiLoader, useAiTask } from "@/components/ai-task";
import { ErrorNotice } from "@/components/error-notice";
import type { Locale } from "@/i18n/config";
import type { AtsPreview, LetterPreview } from "@/lib/ai/previews";
import type { ResumeOption } from "@/lib/resume/options";
import { LetterOptions, letterOptions, type LetterOptionLabels } from "../letters/letter-options";

type Mode = "check" | "letter";

type Labels = {
  mode: { label: string; check: string; checkHint: string; letter: string; letterHint: string };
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

const MODES = [
  { value: "check", icon: ScanSearch },
  { value: "letter", icon: Mail },
] as const;

/**
 * A posting from anywhere (pasted, or its link) and one CV: check how well they match for an ATS, or write
 * a cover letter for it. The keywords, or the letter, appear as the AI writes them.
 */
export function AtsForm({
  locale,
  resumes,
  labels,
  letter,
  ai,
}: {
  locale: Locale;
  resumes: ResumeOption[];
  labels: Labels;
  letter: LetterOptionLabels & { write: string };
  ai: AiDict;
}) {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>("check");
  const checkTask = useAiTask<{ href: string }, AtsPreview>("ats");
  const letterTask = useAiTask<{ href: string }, LetterPreview>("posting-letter");
  const [fetching, setFetching] = useState(false); // a link to fetch, not pasted text
  const current = mode === "check" ? checkTask : letterTask;
  const { state } = current;
  const busy = state.status === "running" || state.status === "done"; // done: until the result's page opens
  const found = checkTask.state.status === "running" ? checkTask.state.partial : null;
  const written = letterTask.state.status === "running" ? letterTask.state.partial : null;
  const field = "field text-sm";

  const submit = async (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const text = String(form.get("text") ?? "");
    const url = String(form.get("url") ?? "");
    const posting = { resumeId: form.get("resumeId"), text, url };
    setFetching(!text.trim() && !!url.trim());
    const result =
      mode === "check"
        ? await checkTask.run({ ...posting, locale })
        : await letterTask.run({ source: posting, options: letterOptions(form), locale });
    if (result && current.isShown()) router.push(result.href);
  };

  return (
    <>
      {busy && (
        <AiLoader
          state={state.status === "running" ? state : { status: "running", step: "save", phase: "working", progress: 1, partial: null }}
          steps={aiSteps(ai, mode === "check" ? "ats" : "posting-letter").filter((step) => fetching || step.key !== "fetch")}
          phases={ai.phases}
        >
          {found && (found.keywords.length > 0 || found.title) && <AtsPreviewView data={found} ai={ai} />}
          {written && written.paragraphs.length > 0 && <LetterPreviewView data={written} ai={ai} />}
        </AiLoader>
      )}
      {/* Hidden, not removed: a failed try keeps the pasted posting */}
      <form hidden={busy} onSubmit={submit} className="ai-card space-y-5 p-5 sm:p-6">
        <fieldset className="min-w-0">
          <legend className="mb-2 text-sm font-medium text-fg">{labels.mode.label}</legend>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {MODES.map(({ value, icon: Icon }) => (
              <label
                key={value}
                className="flex cursor-pointer items-start gap-3 rounded-lg border border-line p-3 text-fg-subtle transition-colors hover:border-line-strong has-[:checked]:border-brand-400/40 has-[:checked]:bg-brand-500/[0.08] has-[:checked]:text-brand-300 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-brand-400"
              >
                <input type="radio" name="mode" value={value} checked={mode === value} onChange={() => setMode(value)} className="sr-only" />
                <Icon aria-hidden className="mt-0.5 size-4 shrink-0" />
                <span className="min-w-0">
                  <span className="block text-sm font-medium text-fg">{labels.mode[value]}</span>
                  <span className="block text-xs text-fg-subtle">{labels.mode[`${value}Hint`]}</span>
                </span>
              </label>
            ))}
          </div>
        </fieldset>
        <label className="block space-y-1.5 text-sm">
          <span className="flex items-center gap-1.5 font-medium text-fg">
            <FileText aria-hidden className="size-4 text-fg-subtle" />
            {labels.cv}
          </span>
          <select name="resumeId" className={`${field} max-w-md`}>
            {resumes.map((resume) => (
              <option key={resume.id} value={resume.id}>
                {resume.label}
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
        {mode === "letter" && <LetterOptions language={null} labels={letter} />}
        <button type="submit" className="btn btn-primary w-full sm:w-auto">
          <Sparkles aria-hidden />
          {mode === "check" ? labels.submit : letter.write}
        </button>
        {state.status === "error" && <ErrorNotice>{aiError(ai, labels.errors, state.error)}</ErrorNotice>}
      </form>
    </>
  );
}
