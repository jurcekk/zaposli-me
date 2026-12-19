"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { CircleCheck, Sparkles, Target } from "lucide-react";
import { aiError, aiSteps, BatchPreviewView, MatchPreviewView, type AiDict } from "@/components/ai-previews";
import { AiLoader, AiOverlay, useAiTask } from "@/components/ai-task";
import type { Locale } from "@/i18n/config";
import { fill } from "@/i18n/fill";
import type { BatchPreview, MatchPreview } from "@/lib/ai/previews";

type Labels = { idle: string; errors: Record<string, string> };

/** Scores up to ten new jobs against the primary CV, showing each score as it lands. */
export function FindMatchesButton({ locale, labels, found, noneNew, ai }: { locale: Locale; labels: Labels; found: string; noneNew: string; ai: AiDict }) {
  const router = useRouter();
  const { state, run, running } = useAiTask<{ scored: number }, BatchPreview>("find-matches");
  const [message, setMessage] = useState<string | null>(null);
  return (
    <div className="space-y-2">
      <button
        type="button"
        disabled={running}
        onClick={async () => {
          setMessage(null);
          const result = await run({ locale });
          if (!result) return;
          setMessage(result.scored ? fill(found, { count: result.scored }) : noneNew);
          router.refresh();
        }}
        className="btn btn-ai"
      >
        <Sparkles aria-hidden />
        {labels.idle}
      </button>
      {state.status === "running" && (
        <AiOverlay state={state} steps={aiSteps(ai, "find-matches")} phases={ai.phases}>
          {state.partial && state.partial.items.length > 0 && <BatchPreviewView data={state.partial} ai={ai} />}
        </AiOverlay>
      )}
      {state.status === "error" ? (
        <p role="alert" className="text-sm text-rose-300">
          {aiError(ai, labels.errors, state.error)}
        </p>
      ) : (
        message && (
          <p role="status" className="flex animate-pop items-center gap-1.5 text-sm text-emerald-300">
            <CircleCheck aria-hidden className="size-4" />
            {message}
          </p>
        )
      )}
    </div>
  );
}

/** The job page's match test: the loader takes the card's place and shows each requirement as it is checked. */
export function CheckMatchButton({
  jobId,
  locale,
  labels,
  title,
  hint,
  ai,
}: {
  jobId: string;
  locale: Locale;
  labels: Labels;
  title: string;
  hint: string;
  ai: AiDict;
}) {
  const router = useRouter();
  const { state, run } = useAiTask<{ scored: number }, MatchPreview>("job-match");
  if (state.status === "running" || state.status === "done") {
    // "done" keeps the loader until the refreshed page shows the result
    const running = state.status === "running" ? state : { status: "running" as const, step: "score", phase: "writing" as const, progress: 1, partial: null };
    return (
      <AiLoader state={running} steps={aiSteps(ai, "job-match")} phases={ai.phases}>
        {running.partial && running.partial.requirements.length > 0 && <MatchPreviewView data={running.partial} ai={ai} />}
      </AiLoader>
    );
  }
  return (
    <div className="ai-card space-y-3 p-5">
      <p className="section-title flex items-center gap-2">
        <Target aria-hidden className="size-4 text-violet-300" />
        {title}
      </p>
      <p className="text-sm text-fg-muted">{hint}</p>
      <button
        type="button"
        onClick={async () => {
          if (!(await run({ jobId, locale }))) return;
          router.refresh();
        }}
        className="btn btn-ai w-full"
      >
        <Sparkles aria-hidden />
        {labels.idle}
      </button>
      {state.status === "error" && (
        <p role="alert" className="text-sm text-rose-300">
          {aiError(ai, labels.errors, state.error)}
        </p>
      )}
    </div>
  );
}
