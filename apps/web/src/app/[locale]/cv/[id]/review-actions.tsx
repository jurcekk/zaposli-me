"use client";

import { useRouter } from "next/navigation";
import { aiError, aiSteps, ReviewPreviewView, type AiDict } from "@/components/ai-previews";
import { AiOverlay, useAiTask } from "@/components/ai-task";
import { celebrate } from "@/components/fx";
import type { Locale } from "@/i18n/config";
import type { ReviewPreview } from "@/lib/ai/previews";
import { deleteResume } from "../actions";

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
  const { state, run, running } = useAiTask<unknown, ReviewPreview>("cv-review");
  return (
    <div className="space-y-1">
      <button
        type="button"
        disabled={running}
        onClick={async () => {
          if ((await run({ resumeId, locale })) === null) return;
          celebrate();
          router.refresh();
        }}
        className={`btn ${primary ? "btn-ai" : "btn-ai btn-sm"}`}
      >
        <span aria-hidden>✨</span>
        {label}
      </button>
      {state.status === "running" && (
        <AiOverlay state={state} steps={aiSteps(ai, "cv-review")} phases={ai.phases}>
          {state.partial && <ReviewPreviewView data={state.partial} ai={ai} categories={categories} />}
        </AiOverlay>
      )}
      {state.status === "error" && (
        <p role="alert" className="text-sm font-bold text-rose-600">
          {aiError(ai, errors, state.error)}
        </p>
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
      <button type="submit" className="btn btn-ghost btn-sm text-rose-600">
        🗑️ {label}
      </button>
    </form>
  );
}
