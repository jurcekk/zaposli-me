"use client";

import { useRouter } from "next/navigation";
import { Sparkles, Trash2 } from "lucide-react";
import { aiError, aiSteps, ReviewPreviewView, type AiDict } from "@/components/ai-previews";
import { AiOverlay, useAiTask } from "@/components/ai-task";
import { ErrorNotice } from "@/components/error-notice";
import { celebrate } from "@/components/fx";
import type { Locale } from "@/i18n/config";
import type { ReviewPreview } from "@/lib/ai/previews";
import { deleteResume } from "../actions";
import { isTopScore } from "../score";

/** Runs the AI review again (or for the first time) and shows the new score. */
export function ReviewAgainButton({
  resumeId,
  locale,
  label,
  errors,
  ai,
  categories,
  primary = false,
}: {
  resumeId: string;
  locale: Locale;
  label: string;
  errors: Record<string, string>;
  ai: AiDict;
  categories: Record<string, string>;
  primary?: boolean;
}) {
  const router = useRouter();
  const { state, run, running } = useAiTask<{ overall?: number }, ReviewPreview>("cv-review");
  return (
    <div className="space-y-2">
      <button
        type="button"
        disabled={running}
        onClick={async () => {
          const result = await run({ resumeId, locale });
          if (result === null) return;
          if (isTopScore(result.overall)) celebrate();
          router.refresh();
        }}
        className={`btn ${primary ? "btn-primary" : "btn-ai btn-sm"}`}
      >
        <Sparkles aria-hidden />
        {label}
      </button>
      {state.status === "running" && (
        <AiOverlay state={state} steps={aiSteps(ai, "cv-review")} phases={ai.phases}>
          {state.partial && <ReviewPreviewView data={state.partial} ai={ai} categories={categories} />}
        </AiOverlay>
      )}
      {state.status === "error" && (
        <ErrorNotice className="max-w-xs text-left">{aiError(ai, errors, state.error)}</ErrorNotice>
      )}
    </div>
  );
}

export function DeleteResumeButton({
  resumeId,
  locale,
  label,
  confirmText,
}: {
  resumeId: string;
  locale: Locale;
  label: string;
  confirmText: string;
}) {
  return (
    <form action={deleteResume} onSubmit={(e) => !confirm(confirmText) && e.preventDefault()}>
      <input type="hidden" name="resumeId" value={resumeId} />
      <input type="hidden" name="locale" value={locale} />
      <button type="submit" className="btn btn-ghost-danger btn-sm">
        <Trash2 aria-hidden />
        {label}
      </button>
    </form>
  );
}
