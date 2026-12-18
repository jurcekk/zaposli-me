"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import type { Locale } from "@/i18n/config";
import { LENGTHS, TONES } from "@/lib/letters/text";
import { createCoverLetter, type LetterError } from "./actions";

type Labels = {
  write: string;
  writing: string;
  tone: string;
  tones: Record<(typeof TONES)[number], string>;
  length: string;
  lengths: Record<(typeof LENGTHS)[number], string>;
  language: string;
  languages: Record<Locale, string>;
  errors: Record<LetterError, string>;
};

/** Tone, length and language for a new cover letter (the job's language preselected). */
export function LetterForm({ jobId, locale, defaultLanguage, labels }: { jobId: string; locale: Locale; defaultLanguage: Locale; labels: Labels }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const select = "w-full rounded-md border border-slate-300 bg-white px-2 py-1 text-sm";
  return (
    <form
      className="space-y-2"
      onSubmit={(event) => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        startTransition(async () => {
          setError(null);
          const result = await createCoverLetter({
            jobId,
            language: String(form.get("language")),
            tone: String(form.get("tone")),
            length: String(form.get("length")),
          });
          if ("error" in result) setError(labels.errors[result.error]);
          else router.push(`/${locale}/letters/${result.letterId}`);
        });
      }}
    >
      <div className="grid grid-cols-3 gap-2 text-xs text-slate-600">
        <label className="space-y-1">
          <span>{labels.tone}</span>
          <select name="tone" defaultValue="formal" className={select}>
            {TONES.map((tone) => (
              <option key={tone} value={tone}>
                {labels.tones[tone]}
              </option>
            ))}
          </select>
        </label>
        <label className="space-y-1">
          <span>{labels.length}</span>
          <select name="length" defaultValue="standard" className={select}>
            {LENGTHS.map((length) => (
              <option key={length} value={length}>
                {labels.lengths[length]}
              </option>
            ))}
          </select>
        </label>
        <label className="space-y-1">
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
      <button
        type="submit"
        disabled={pending}
        className="rounded-md bg-white px-3 py-1.5 text-sm font-medium text-indigo-700 ring-1 ring-indigo-300 hover:bg-indigo-50 disabled:opacity-60"
      >
        {pending ? labels.writing : labels.write}
      </button>
      {error && (
        <p role="alert" className="text-sm text-red-700">
          {error}
        </p>
      )}
    </form>
  );
}
