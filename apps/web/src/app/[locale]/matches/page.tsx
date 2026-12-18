import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { JobCard } from "@/components/job-card";
import { MatchBadge, MatchDetails, matchLevel } from "@/components/match-score";
import { getDictionary, getLocale, t, type Dictionary } from "@/i18n";
import type { Locale } from "@/i18n/config";
import { getCurrentUser } from "@/lib/auth";
import { fitsPreferences } from "@/lib/matching/rules";
import { primaryResume, readMatch, targetJobs, userPreferences } from "@/lib/matching/service";
import { createClient } from "@/lib/supabase/server";
import { loadTarget, type Target } from "@/lib/target";
import { FindMatchesButton } from "./match-buttons";

// Scoring ten jobs runs several AI calls
export const maxDuration = 120;

export async function generateMetadata(): Promise<Metadata> {
  const dict = await getDictionary();
  return { title: dict.matches.title, robots: { index: false } };
}

export default async function MatchesPage() {
  const locale = await getLocale();
  const dict = await getDictionary(locale);
  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 py-8">
      <header className="space-y-1">
        <h1 className="text-2xl font-bold">{dict.matches.title}</h1>
        <p className="text-slate-600">{dict.matches.subtitle}</p>
      </header>
      <Suspense fallback={<p className="text-sm text-slate-500">{dict.common.loading}</p>}>
        <Matches locale={locale} dict={dict} />
      </Suspense>
    </div>
  );
}

async function Matches({ locale, dict }: { locale: Locale; dict: Dictionary }) {
  const user = await getCurrentUser();
  if (!user) notFound();
  const supabase = await createClient();
  const resume = await primaryResume(supabase, user.id);
  const text = dict.matches;

  if (!resume) {
    const target = await loadTarget(supabase, user.id);
    if (target) return <TargetOnly target={target} userId={user.id} locale={locale} dict={dict} />;
    return (
      <div className="space-y-3 rounded-lg border border-dashed border-slate-300 p-8 text-center text-sm text-slate-600">
        <p>{text.noCv}</p>
        <div className="flex flex-wrap justify-center gap-3">
          <Link href={`/${locale}/cv`} className="rounded-md bg-indigo-600 px-4 py-2 font-medium text-white hover:bg-indigo-500">
            {text.uploadCv}
          </Link>
          <Link href={`/${locale}/settings#target`} className="rounded-md bg-white px-4 py-2 font-medium text-indigo-700 ring-1 ring-indigo-200 hover:bg-indigo-50">
            {text.setTarget}
          </Link>
        </div>
      </div>
    );
  }

  const [{ data: found }, { data: meta }, prefs] = await Promise.all([
    supabase
      .from("matches")
      .select("job_id, score, explanation, created_at, jobs!inner(slug, title, company_name, cities, work_mode, remote_abroad, seniority, is_active)")
      .eq("resume_id", resume.id)
      .eq("jobs.is_active", true)
      .order("score", { ascending: false })
      .limit(50),
    supabase.from("resumes").select("title").eq("id", resume.id).single(),
    userPreferences(supabase, user.id),
  ]);
  // Settings may have changed since these jobs were scored
  const rows = (found ?? []).filter((row) => fitsPreferences(row.jobs, prefs));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-4 rounded-lg border border-slate-200 bg-white p-4">
        <div className="space-y-1 text-sm text-slate-600">
          <p>
            {t(text.basedOn, { title: meta?.title || dict.cv.defaultTitle })} ·{" "}
            <Link href={`/${locale}/cv/${resume.id}`} className="text-indigo-700 hover:underline">
              {dict.nav.cv}
            </Link>
          </p>
          <p className="text-xs text-slate-500">
            {text.preferencesHint}{" "}
            <Link href={`/${locale}/settings`} className="text-indigo-700 hover:underline">
              {text.preferencesLink}
            </Link>
            .
          </p>
        </div>
        <FindMatchesButton
          locale={locale}
          labels={{ idle: text.find, pending: text.finding, errors: text.errors }}
          found={text.found}
          noneNew={text.noneNew}
        />
      </div>

      {!rows.length ? (
        <p className="rounded-lg border border-dashed border-slate-300 p-8 text-center text-sm text-slate-500">{text.empty}</p>
      ) : (
        <ul className="space-y-3">
          {rows.map((row) => {
            const match = readMatch(row);
            const job = row.jobs;
            const place = [job.cities.join(", "), job.work_mode ? dict.workMode[job.work_mode] : null].filter(Boolean).join(" · ");
            return (
              <li key={row.job_id} className="space-y-3 rounded-lg border border-slate-200 bg-white p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h2 className="font-semibold">
                      <Link href={`/${locale}/jobs/${job.slug}`} className="hover:text-indigo-700">
                        {job.title}
                      </Link>
                    </h2>
                    <p className="text-sm text-slate-600">
                      {job.company_name}
                      {place && <span className="text-slate-400"> · {place}</span>}
                    </p>
                  </div>
                  <div className="flex flex-col items-end gap-1">
                    <MatchBadge score={match.score} />
                    <span className="text-xs text-slate-500">{text.levels[matchLevel(match.score)]}</span>
                  </div>
                </div>
                <MatchDetails explanation={match.explanation} dict={dict} compact />
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

/** No CV yet: jobs closest to the desired position, without AI scores. */
async function TargetOnly({ target, userId, locale, dict }: { target: Target; userId: string; locale: Locale; dict: Dictionary }) {
  const text = dict.matches;
  let jobs: Awaited<ReturnType<typeof targetJobs>> = [];
  let failed = false;
  try {
    jobs = await targetJobs(await createClient(), userId, target, 30);
  } catch (error) {
    console.error("Matching by position failed", error);
    failed = true;
  }
  return (
    <div className="space-y-4">
      <div className="rounded-lg border border-indigo-200 bg-indigo-50 p-4 text-sm text-indigo-900">
        <p>{t(text.byTarget, { target: target.role ?? target.categories.map((c) => dict.category[c]).join(", ") })}</p>
        <Link href={`/${locale}/cv`} className="mt-2 inline-block font-medium underline">
          {text.addCvForScores}
        </Link>
      </div>
      {failed ? (
        <p className="text-sm text-red-700">{text.errors.no_key}</p>
      ) : !jobs.length ? (
        <p className="rounded-lg border border-dashed border-slate-300 p-8 text-center text-sm text-slate-500">{text.noJobsYet}</p>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {jobs.map((job) => (
            <JobCard key={job.id} job={job} locale={locale} dict={dict} />
          ))}
        </div>
      )}
    </div>
  );
}
