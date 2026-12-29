"use client";

import { useRouter } from "next/navigation";
import { Sparkles } from "lucide-react";
import { aiError, aiSteps, TailorPreviewView, type AiDict } from "@/components/ai-previews";
import { AiOverlay, useAiTask } from "@/components/ai-task";
import { ErrorNotice } from "@/components/error-notice";
import type { Locale } from "@/i18n/config";
import type { TailorPreview } from "@/lib/ai/previews";

/** Tailors the primary CV to a job, showing each proposed change as it is written, then opens the result. */
export function TailorButton({
  jobId,
  locale,
  labels,
  ai,
}: {
  jobId: string;
  locale: Locale;
  labels: { button: string; errors: Record<string, string> };
  ai: AiDict;
}) {
  const router = useRouter();
  const { state, run, running, isShown } = useAiTask<{ href: string }, TailorPreview>("tailor");
  const overlay =
    state.status === "running"
      ? state
      : state.status === "done" // until the next page opens
        ? { status: "running" as const, step: "save", phase: "working" as const, progress: 1, partial: null }
        : null;
  return (
    <div className="space-y-2">
      <button
        type="button"
        disabled={running || state.status === "done"}
        onClick={async () => {
          const result = await run({ jobId, locale });
          if (result && isShown()) router.push(result.href);
        }}
        className="btn btn-ai w-full"
      >
        <Sparkles aria-hidden />
        {labels.button}
      </button>
      {overlay && (
        <AiOverlay state={overlay} steps={aiSteps(ai, "tailor")} phases={ai.phases}>
          {overlay.partial && overlay.partial.changes > 0 && <TailorPreviewView data={overlay.partial} ai={ai} />}
        </AiOverlay>
      )}
      {state.status === "error" && (
        <ErrorNotice>{aiError(ai, labels.errors, state.error)}</ErrorNotice>
      )}
    </div>
  );
}
