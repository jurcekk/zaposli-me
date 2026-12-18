"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import type { Locale } from "@/i18n/config";
import { checkAts, type AtsError } from "./actions";

type Labels = {
  cv: string;
  text: string;
  textPlaceholder: string;
  or: string;
  url: string;
  urlPlaceholder: string;
  urlHint: string;
  submit: string;
  pending: string;
  errors: Record<AtsError, string>;
};

export function AtsForm({ locale, resumes, labels }: { locale: Locale; resumes: { id: string; title: string }[]; labels: Labels }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const field = "w-full rounded-md border border-slate-300 px-3 py-2 text-sm";
  return (
    <form
      className="space-y-4 rounded-lg border border-slate-200 bg-white p-6"
      onSubmit={(event) => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        startTransition(async () => {
          setError(null);
          const result = await checkAts({
            resumeId: String(form.get("resumeId")),
            text: String(form.get("text") ?? ""),
            url: String(form.get("url") ?? ""),
            locale,
          });
          if ("error" in result) setError(labels.errors[result.error]);
          else router.push(`/${locale}/ats/${result.checkId}`);
        });
      }}
    >
      <label className="block space-y-1 text-sm">
        <span className="font-medium">{labels.cv}</span>
        <select name="resumeId" className={`${field} max-w-md`}>
          {resumes.map((resume) => (
            <option key={resume.id} value={resume.id}>
              {resume.title}
            </option>
          ))}
        </select>
      </label>
      <label className="block space-y-1 text-sm">
        <span className="font-medium">{labels.text}</span>
        <textarea name="text" rows={10} maxLength={30_000} placeholder={labels.textPlaceholder} className={field} />
      </label>
      <p className="text-center text-xs uppercase tracking-wide text-slate-400">{labels.or}</p>
      <label className="block space-y-1 text-sm">
        <span className="font-medium">{labels.url}</span>
        <input name="url" type="url" placeholder={labels.urlPlaceholder} className={field} />
        <span className="block text-xs text-slate-500">{labels.urlHint}</span>
      </label>
      <button
        type="submit"
        disabled={pending}
        className="rounded-md bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-500 disabled:opacity-60"
      >
        {pending ? labels.pending : labels.submit}
      </button>
      {error && (
        <p role="alert" className="text-sm text-red-700">
          {error}
        </p>
      )}
    </form>
  );
}
