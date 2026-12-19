"use client";

import { useRouter } from "next/navigation";
import { Sparkles } from "lucide-react";
import { aiError, aiSteps, LetterPreviewView, type AiDict } from "@/components/ai-previews";
import { AiOverlay, useAiTask } from "@/components/ai-task";
import type { Locale } from "@/i18n/config";
import type { LetterPreview } from "@/lib/ai/previews";
import { LENGTHS, TONES } from "@/lib/letters/text";

type Labels = {
  write: string;
  tone: string;
  tones: Record<(typeof TONES)[number], string>;
  length: string;
  lengths: Record<(typeof LENGTHS)[number], string>;
  language: string;
  languages: Record<Locale, string>;
  errors: Record<string, string>;
};

/** Tone, length and language for a new cover letter (the job's language preselected); the letter streams in. */
export function LetterForm({
  jobId,
  locale,
  defaultLanguage,
  labels,
  ai,
}: {
  jobId: string;
  locale: Locale;
  defaultLanguage: Locale;
  labels: Labels;
  ai: AiDict;
}) {
  const router = useRouter();
  const { state, run, running } = useAiTask<{ href: string }, LetterPreview>("cover-letter");
  const select = "field text-sm";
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
        const form = new FormData(event.currentTarget);
        const result = await run({
          jobId,
          language: String(form.get("language")),
          tone: String(form.get("tone")),
          length: String(form.get("length")),
          locale,
        });
        if (result) router.push(result.href);
      }}
    >
      <div className="grid grid-cols-2 gap-2 text-xs font-medium text-fg-subtle">
        <label className="col-span-2 space-y-1.5">
          <span>{labels.tone}</span>
          <select name="tone" defaultValue="formal" className={select}>
            {TONES.map((tone) => (
              <option key={tone} value={tone}>
                {labels.tones[tone]}
              </option>
            ))}
          </select>
        </label>
        <label className="space-y-1.5">
          <span>{labels.length}</span>
          <select name="length" defaultValue="standard" className={select}>
            {LENGTHS.map((length) => (
              <option key={length} value={length}>
                {labels.lengths[length]}
              </option>
            ))}
          </select>
        </label>
        <label className="space-y-1.5">
          <span>{labels.language}</span>
          <select name="language" defaultValue={defaultLanguage} className={select}>
            {(["sr", "en"] as const).map((language) => (
              <option key={language} value={language}>
                {labels.languages[language]}
              </option>
            ))}
          </select>
        </label>
      </div>
      <button type="submit" disabled={running || state.status === "done"} className="btn btn-ai w-full">
        <Sparkles aria-hidden />
        {labels.write}
      </button>
      {overlay && (
        <AiOverlay state={overlay} steps={aiSteps(ai, "cover-letter")} phases={ai.phases}>
          {overlay.partial && overlay.partial.paragraphs.length > 0 && <LetterPreviewView data={overlay.partial} ai={ai} />}
        </AiOverlay>
      )}
      {state.status === "error" && (
        <p role="alert" className="text-sm text-rose-300">
          {aiError(ai, labels.errors, state.error)}
        </p>
      )}
    </form>
  );
}
