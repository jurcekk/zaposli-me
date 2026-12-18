"use client";

import { useState, useTransition } from "react";
import type { Locale } from "@/i18n/config";
import { deleteResume, reviewAgain, type ResumeActionError } from "../actions";

export function ReviewAgainButton({
  resumeId,
  locale,
  label,
  pendingLabel,
  errors,
  primary = false,
}: {
  resumeId: string;
  locale: Locale;
  label: string;
  pendingLabel: string;
  errors: Record<ResumeActionError, string>;
  primary?: boolean;
}) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="space-y-1">
      <button
        type="button"
        disabled={pending}
        onClick={() =>
          startTransition(async () => {
            setError(null);
            const result = await reviewAgain({ resumeId, locale });
            if (result?.error) setError(errors[result.error]);
          })
        }
        className={`rounded-md px-3 py-1.5 text-sm font-medium disabled:opacity-60 ${
          primary ? "bg-indigo-600 text-white hover:bg-indigo-500" : "bg-white text-slate-700 ring-1 ring-slate-300 hover:bg-slate-50"
        }`}
      >
        {pending ? pendingLabel : label}
      </button>
      {error && (
        <p role="alert" className="text-sm text-red-700">
          {error}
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
      <button type="submit" className="rounded-md px-3 py-1.5 text-sm text-red-700 hover:bg-red-50">
        {label}
      </button>
    </form>
  );
}
