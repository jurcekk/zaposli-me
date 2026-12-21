import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ArrowRight, Compass, FileText, Pencil, Target as TargetIcon, Telescope } from "lucide-react";
import { ScoreRing } from "@/components/fx";
import { JobCard } from "@/components/job-card";
import { MatchDetails, matchLevel } from "@/components/match-score";
import { AiBadge, EmptyState, Notice, PageHeader, scoreTier, TIER_STYLES } from "@/components/ui";
import { getDictionary, getLocale, t, type Dictionary } from "@/i18n";
import type { Locale } from "@/i18n/config";
import { getDb } from "@/lib/db";
import type { Json, JobRow } from "@/lib/db/types";
import { PrimarySelect } from "@/app/[locale]/cv/primary-cv";
import { fitsPreferences } from "@/lib/matching/rules";
import { primaryResume, readMatch, targetJobs, userPreferences } from "@/lib/matching/service";
import { resumeOptions } from "@/lib/resume/options";
import { loadTarget, type Target } from "@/lib/target";
import { FindMatchesButton } from "./match-buttons";

export async function generateMetadata(): Promise<Metadata> {
  const dict = await getDictionary();
  return { title: dict.matches.title, robots: { index: false } };
}

export default async function MatchesPage() {
  const locale = await getLocale();
  const dict = await getDictionary(locale);
  return (
    <div className="mx-auto max-w-5xl space-y-6 px-4 py-10 sm:px-6">
      <PageHeader icon={TargetIcon} color="emerald" title={dict.matches.title} subtitle={dict.matches.subtitle} />
      <Suspense fallback={<div className="skeleton h-64" />}>
        <Matches locale={locale} dict={dict} />
      </Suspense>
    </div>
  );
}

async function Matches({ locale, dict }: { locale: Locale; dict: Dictionary }) {
  const resume = await primaryResume();
  const text = dict.matches;

  if (!resume) {
    const target = await loadTarget();
    if (target) return <TargetOnly target={target} locale={locale} dict={dict} />;
    return (
      <EmptyState icon={Compass} title={text.noCv}>
        <div className="flex flex-wrap justify-center gap-3">
          <Link href={`/${locale}/cv`} className="btn btn-primary">
            <FileText aria-hidden />
            {text.uploadCv}
          </Link>
          <Link href={`/${locale}/settings#target`} className="btn btn-secondary">
            <Pencil aria-hidden />
            {text.setTarget}
          </Link>
        </div>
      </EmptyState>
    );
  }

  const db = await getDb();
  const found = db
    .all<
      { job_id: string; score: number; explanation: Json; created_at: string } & Pick<
        JobRow,
        "slug" | "title" | "company_name" | "cities" | "work_mode" | "remote_abroad" | "seniority"
      >
    >(
      `select m.job_id, m.score, m.explanation, m.created_at,
              j.slug, j.title, j.company_name, j.cities, j.work_mode, j.remote_abroad, j.seniority
       from matches m join jobs j on j.id = m.job_id
       where m.resume_id = ? and j.is_active = 1 and j.is_hidden = 0
       order by m.score desc limit 50`,
      resume.id,
    )
    .map(({ job_id, score, explanation, created_at, ...job }) => ({ job_id, score, explanation, created_at, jobs: job }));
  const [prefs, resumes] = await Promise.all([userPreferences(), resumeOptions(locale, dict)]);
  // Settings may have changed since these jobs were scored
  const rows = found.filter((row) => fitsPreferences(row.jobs, prefs));

  return (
    <div className="space-y-4">
      <div className="ai-card flex flex-wrap items-center justify-between gap-4 p-5">
        <div className="min-w-0 space-y-2 text-sm text-fg-muted">
          <AiBadge />
          {resumes.length > 1 ? (
            <PrimarySelect resumes={resumes} label={text.basedOn} />
          ) : (
            <p className="font-medium text-fg">
              {text.basedOn}:{" "}
              <Link href={`/${locale}/cv/${resume.id}`} className="link">
                {resumes[0].label}
              </Link>
            </p>
          )}
          <p className="text-xs text-fg-subtle">
            {text.preferencesHint}{" "}
            <Link href={`/${locale}/settings`} className="link">
              {text.preferencesLink}
            </Link>
            .
          </p>
        </div>
        <FindMatchesButton
          locale={locale}
          labels={{ idle: text.find, errors: text.errors }}
          found={text.found}
          noneNew={text.noneNew}
          ai={dict.ai}
        />
      </div>

      {!rows.length ? (
        <EmptyState icon={Telescope} title={text.empty} />
      ) : (
        <ul className="space-y-3">
          {rows.map((row, i) => {
            const match = readMatch(row);
            const job = row.jobs;
            const place = [job.cities.join(", "), job.work_mode ? dict.workMode[job.work_mode] : null].filter(Boolean).join(" · ");
            return (
              <li key={row.job_id} className="card animate-rise space-y-4 p-5" style={{ animationDelay: `${Math.min(i, 8) * 40}ms` }}>
                <div className="flex items-center gap-4">
                  <ScoreRing score={match.score} size={60} stroke={5} />
                  <div className="min-w-0 flex-1">
                    <h2 className="font-medium leading-snug text-fg">
                      <Link href={`/${locale}/jobs/${job.slug}`} className="transition-colors hover:text-brand-300">
                        {job.title}
                      </Link>
                    </h2>
                    <p className="text-sm text-fg-muted">
                      {job.company_name}
                      {place && <span className="text-fg-subtle"> · {place}</span>}
                    </p>
                    <span className={`chip mt-2 ${TIER_STYLES[scoreTier(match.score)].chip}`}>{text.levels[matchLevel(match.score)]}</span>
                  </div>
                  <Link href={`/${locale}/jobs/${job.slug}`} className="btn btn-secondary btn-sm hidden sm:inline-flex">
                    {text.open}
                    <ArrowRight aria-hidden />
                  </Link>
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
async function TargetOnly({ target, locale, dict }: { target: Target; locale: Locale; dict: Dictionary }) {
  const text = dict.matches;
  let jobs: Awaited<ReturnType<typeof targetJobs>> = [];
  let failed = false;
  try {
    jobs = await targetJobs(target, 30);
  } catch (error) {
    console.error("Matching by position failed", error);
    failed = true;
  }
  return (
    <div className="space-y-4">
      <Notice tone="info" icon={Compass}>
        <p>{t(text.byTarget, { target: target.role ?? target.categories.map((c) => dict.category[c]).join(", ") })}</p>
        <Link href={`/${locale}/cv`} className="link mt-1 inline-block">
          {text.addCvForScores}
        </Link>
      </Notice>
      {failed ? (
        <Notice tone="error">{text.errors.no_key}</Notice>
      ) : !jobs.length ? (
        <EmptyState icon={Telescope} title={text.noJobsYet} />
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {jobs.map((job) => (
            <JobCard key={job.id} job={job} locale={locale} dict={dict} />
          ))}
        </div>
      )}
    </div>
  );
}
