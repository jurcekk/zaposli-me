"use client";

import { useOptimistic, useState, useTransition } from "react";
import { ChevronDown, LoaderCircle, Star } from "lucide-react";
import { useErrorTexts } from "@/components/error-card";
import { ErrorNotice } from "@/components/error-notice";
import { attempt } from "@/lib/attempt";
import type { ResumeOption } from "@/lib/resume/options";
import { setPrimaryResume } from "./actions";

/** Changing the primary CV: the one the job search, tailoring and cover letters use. */
function useSetPrimary() {
  const texts = useErrorTexts();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const setPrimary = (resumeId: string, onStart?: () => void) =>
    startTransition(async () => {
      onStart?.();
      const result = await attempt(() => setPrimaryResume({ resumeId }));
      setError(!result ? texts.connection : "error" in result ? texts.failed : null);
    });
  return { setPrimary, pending, error };
}

/** Picks the primary CV right where it matters: above the CV list, on "For you" and next to the crawler. */
export function PrimarySelect({ resumes, label, hint }: { resumes: ResumeOption[]; label: string; hint?: string }) {
  const { setPrimary, pending, error } = useSetPrimary();
  const [chosen, setChosen] = useOptimistic((resumes.find((resume) => resume.isPrimary) ?? resumes[0]).id);
  return (
    <div className="min-w-0 space-y-2">
      <label className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2 text-sm">
        <span className="flex items-center gap-1.5 font-medium text-fg">
          <Star aria-hidden className="size-4 shrink-0 fill-current text-brand-400" />
          {label}
        </span>
        <span className="relative min-w-0 max-w-full">
          <select
            value={chosen}
            disabled={pending}
            onChange={(event) => {
              const resumeId = event.target.value;
              setPrimary(resumeId, () => setChosen(resumeId));
            }}
            className="field min-h-9 w-full max-w-sm cursor-pointer appearance-none truncate py-1.5 pr-9 text-sm font-medium"
          >
            {resumes.map((resume) => (
              <option key={resume.id} value={resume.id}>
                {resume.label}
              </option>
            ))}
          </select>
          <span aria-hidden className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-fg-subtle">
            {pending ? <LoaderCircle className="size-4 animate-spin" /> : <ChevronDown className="size-4" />}
          </span>
        </span>
      </label>
      {hint && <p className="text-xs text-fg-subtle">{hint}</p>}
      {error && <ErrorNotice>{error}</ErrorNotice>}
    </div>
  );
}

/** Makes the CV on its own page the primary one. */
export function SetPrimaryButton({ resumeId, label, hint }: { resumeId: string; label: string; hint: string }) {
  const { setPrimary, pending, error } = useSetPrimary();
  return (
    <div className="space-y-2">
      <button type="button" disabled={pending} title={hint} onClick={() => setPrimary(resumeId)} className="btn btn-secondary btn-sm">
        {pending ? <LoaderCircle aria-hidden className="animate-spin" /> : <Star aria-hidden />}
        {label}
      </button>
      {error && <ErrorNotice className="max-w-xs">{error}</ErrorNotice>}
    </div>
  );
}
