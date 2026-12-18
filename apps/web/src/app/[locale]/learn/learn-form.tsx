"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import type { Locale } from "@/i18n/config";
import { HOURS_PER_WEEK } from "@/lib/learning/plan";
import { createPlan, type LearnError } from "./actions";

type Option = { value: string; label: string };
type Labels = {
  cv: string;
  role: string;
  level: string;
  hours: string;
  hoursOption: string;
  goal: string;
  goalPlaceholder: string;
  submit: string;
  pending: string;
  errors: Record<LearnError, string>;
};

export function LearnForm({
  locale,
  resumes,
  categories,
  seniorities,
  defaults,
  labels,
}: {
  locale: Locale;
  resumes: { id: string; title: string }[];
  categories: Option[];
  seniorities: Option[];
  defaults: { category: string; seniority: string };
  labels: Labels;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const field = "w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm";
  return (
    <form
      className="space-y-4 rounded-lg border border-slate-200 bg-white p-6"
      onSubmit={(event) => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        startTransition(async () => {
          setError(null);
          const result = await createPlan({
            resumeId: String(form.get("resumeId")),
            category: String(form.get("category")),
            seniority: String(form.get("seniority")),
            goal: String(form.get("goal") ?? ""),
            hours: Number(form.get("hours")),
            locale,
          });
          if ("error" in result) setError(labels.errors[result.error]);
          else router.push(`/${locale}/learn/${result.planId}`);
        });
      }}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        {resumes.length > 1 && (
          <label className="space-y-1 text-sm sm:col-span-2">
            <span className="block font-medium">{labels.cv}</span>
            <select name="resumeId" className={field}>
              {resumes.map((resume) => (
                <option key={resume.id} value={resume.id}>
                  {resume.title}
                </option>
              ))}
            </select>
          </label>
        )}
        {resumes.length === 1 && <input type="hidden" name="resumeId" value={resumes[0].id} />}
        <label className="space-y-1 text-sm">
          <span className="block font-medium">{labels.role}</span>
          <select name="category" defaultValue={defaults.category} className={field}>
            {categories.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
        <label className="space-y-1 text-sm">
          <span className="block font-medium">{labels.level}</span>
          <select name="seniority" defaultValue={defaults.seniority} className={field}>
            {seniorities.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
        <label className="space-y-1 text-sm">
          <span className="block font-medium">{labels.hours}</span>
          <select name="hours" defaultValue={5} className={field}>
            {HOURS_PER_WEEK.map((hours) => (
              <option key={hours} value={hours}>
                {labels.hoursOption.replace("{hours}", String(hours))}
              </option>
            ))}
          </select>
        </label>
        <label className="space-y-1 text-sm sm:col-span-2">
          <span className="block font-medium">{labels.goal}</span>
          <textarea name="goal" rows={2} maxLength={500} placeholder={labels.goalPlaceholder} className={field} />
        </label>
      </div>
      <button type="submit" disabled={pending} className="rounded-md bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-500 disabled:opacity-60">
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
