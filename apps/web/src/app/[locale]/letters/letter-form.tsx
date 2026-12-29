"use client";

import { useRouter } from "next/navigation";
import { Sparkles } from "lucide-react";
import { aiError, aiSteps, LetterPreviewView, type AiDict } from "@/components/ai-previews";
import { AiOverlay, useAiTask } from "@/components/ai-task";
import { ErrorNotice } from "@/components/error-notice";
import type { Locale } from "@/i18n/config";
import type { LetterPreview } from "@/lib/ai/previews";
import { LetterOptions, letterOptions, type LetterOptionLabels } from "./letter-options";

type Labels = LetterOptionLabels & { write: string; errors: Record<string, string> };

/**
 * Tone, length and language for a new cover letter (the posting's language preselected); the letter
 * streams in. The posting is one of our jobs or the one of an ATS check.
 */
export function LetterForm({
  posting,
  locale,
  language,
  labels,
  ai,
}: {
  posting: { jobId: string } | { atsCheckId: string };
  locale: Locale;
  language: Locale;
  labels: Labels;
  ai: AiDict;
}) {
  const router = useRouter();
  const task = "jobId" in posting ? "cover-letter" : "posting-letter";
  const { state, run, running, isShown } = useAiTask<{ href: string }, LetterPreview>(task);
  const overlay =
    state.status === "running"
      ? state
      : state.status === "done" // until the letter's page opens
        ? { status: "running" as const, step: "save", phase: "working" as const, progress: 1, partial: null }
        : null;
  return (
    <form
      className="space-y-3"
      onSubmit={async (event) => {
        event.preventDefault();
        const options = letterOptions(new FormData(event.currentTarget));
        const result = await run({ ...("jobId" in posting ? posting : { source: posting }), options, locale });
        if (result && isShown()) router.push(result.href);
      }}
    >
      <LetterOptions language={language} labels={labels} />
      <button type="submit" disabled={running || state.status === "done"} className="btn btn-ai w-full">
        <Sparkles aria-hidden />
        {labels.write}
      </button>
      {overlay && (
        // The posting is already here, so there is nothing to fetch
        <AiOverlay state={overlay} steps={aiSteps(ai, task).filter((step) => step.key !== "fetch")} phases={ai.phases}>
          {overlay.partial && overlay.partial.paragraphs.length > 0 && <LetterPreviewView data={overlay.partial} ai={ai} />}
        </AiOverlay>
      )}
      {state.status === "error" && <ErrorNotice>{aiError(ai, labels.errors, state.error)}</ErrorNotice>}
    </form>
  );
}
