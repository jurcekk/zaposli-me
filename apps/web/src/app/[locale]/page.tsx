import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { MatchBadge } from "@/components/match-score";
import { getDictionary, getLocale, t, type Dictionary } from "@/i18n";
import type { Locale } from "@/i18n/config";
import { hasOpenAIKey } from "@/lib/ai/client";
import { getCurrentUser } from "@/lib/auth";
import { crawlerState, jobCounts } from "@/lib/crawler";
import { formatDateTime } from "@/lib/format";
import { primaryResume } from "@/lib/matching/service";
import { createClient } from "@/lib/supabase/server";
import { loadTarget } from "@/lib/target";

/** The start page: the few steps from a CV to jobs that fit it, each with where it stands. */
export default async function HomePage() {
  const locale = await getLocale();
  const dict = await getDictionary(locale);
  return (
    <div className="mx-auto max-w-4xl space-y-8 px-4 py-10">
      <header className="space-y-2">
        <h1 className="text-3xl font-bold tracking-tight text-slate-900">{dict.home.title}</h1>
        <p className="text-slate-600">{dict.home.subtitle}</p>
      </header>
      <Suspense fallback={<p className="text-sm text-slate-500">{dict.common.loading}</p>}>
        <Dashboard locale={locale} dict={dict} />
      </Suspense>
    </div>
  );
}

async function Dashboard({ locale, dict }: { locale: Locale; dict: Dictionary }) {
  const user = await getCurrentUser();
  const text = dict.home;
  if (!user) {
    return <p className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">{text.noDatabase}</p>;
  }
  const supabase = await createClient();
  const [resume, target, crawler, jobs] = await Promise.all([
    primaryResume(supabase, user.id),
    loadTarget(supabase, user.id),
    crawlerState(),
    jobCounts(),
  ]);
  const [{ data: review }, { data: topMatches }] = await Promise.all([
    resume
      ? supabase
          .from("resume_reviews")
          .select("overall")
          .eq("resume_id", resume.id)
          .order("created_at", { ascending: false })
          .limit(1)
          .maybeSingle()
      : Promise.resolve({ data: null }),
    resume
      ? supabase
          .from("matches")
          .select("score, jobs!inner(slug, title, company_name, is_active)")
          .eq("resume_id", resume.id)
          .eq("jobs.is_active", true)
          .order("score", { ascending: false })
          .limit(5)
      : Promise.resolve({ data: null }),
  ]);
  const keyOk = hasOpenAIKey();
  const lastRun = crawler.run;
  const targetText = target
    ? [target.role, ...target.categories.map((c) => dict.category[c]), target.seniority ? dict.seniority[target.seniority] : null]
        .filter(Boolean)
        .join(" · ")
    : null;

  return (
    <>
      <ol className="space-y-3">
        <Step n={1} done={keyOk} title={text.steps.key.title}>
          {keyOk ? text.steps.key.done : text.steps.key.todo}
        </Step>
        <Step
          n={2}
          done={!!resume}
          title={text.steps.cv.title}
          action={
            <Action href={resume ? `/${locale}/cv/${resume.id}` : `/${locale}/cv`} primary={!resume}>
              {resume ? text.steps.cv.open : text.steps.cv.upload}
            </Action>
          }
        >
          {resume
            ? review?.overall != null
              ? t(text.steps.cv.score, { score: Number(review.overall).toFixed(1) })
              : text.steps.cv.uploaded
            : text.steps.cv.todo}
        </Step>
        <Step
          n={3}
          done={!!target}
          title={text.steps.target.title}
          action={<Action href={`/${locale}/settings#target`}>{target ? text.steps.target.change : text.steps.target.set}</Action>}
        >
          {targetText
            ? `${target?.source === "cv" ? text.steps.target.fromCv : text.steps.target.current} ${targetText}`
            : text.steps.target.todo}
        </Step>
        <Step
          n={4}
          done={jobs.active > 0}
          title={text.steps.crawl.title}
          action={
            <Action href={`/${locale}/crawler`} primary={!!target && jobs.active === 0}>
              {crawler.running ? text.steps.crawl.running : text.steps.crawl.open}
            </Action>
          }
        >
          {lastRun?.finished_at
            ? t(text.steps.crawl.last, { date: formatDateTime(lastRun.finished_at, locale) ?? "", jobs: jobs.active })
            : jobs.active > 0
              ? t(text.steps.crawl.jobsOnly, { jobs: jobs.active })
              : text.steps.crawl.todo}
        </Step>
        <Step
          n={5}
          done={!!topMatches?.length}
          title={text.steps.matches.title}
          action={
            <Action href={`/${locale}/matches`} primary={jobs.active > 0 && !topMatches?.length}>
              {text.steps.matches.open}
            </Action>
          }
        >
          {resume ? text.steps.matches.withCv : text.steps.matches.withoutCv}
        </Step>
      </ol>

      {!!topMatches?.length && (
        <section className="space-y-3">
          <h2 className="text-lg font-semibold">{text.bestMatches}</h2>
          <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200 bg-white">
            {topMatches.map((match) => (
              <li key={match.jobs.slug} className="flex items-center justify-between gap-3 px-4 py-3">
                <div className="min-w-0">
                  <Link href={`/${locale}/jobs/${match.jobs.slug}`} className="font-medium hover:text-indigo-700">
                    {match.jobs.title}
                  </Link>
                  <p className="text-sm text-slate-500">{match.jobs.company_name}</p>
                </div>
                <MatchBadge score={match.score} />
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}

function Step({ n, done, title, action, children }: { n: number; done: boolean; title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <li className="flex flex-wrap items-center gap-4 rounded-lg border border-slate-200 bg-white p-4">
      <span
        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-semibold ${
          done ? "bg-emerald-100 text-emerald-800" : "bg-slate-100 text-slate-600"
        }`}
        aria-hidden
      >
        {done ? "✓" : n}
      </span>
      <div className="min-w-0 flex-1">
        <h2 className="font-semibold">{title}</h2>
        <p className="text-sm text-slate-600">{children}</p>
      </div>
      {action}
    </li>
  );
}

function Action({ href, primary = false, children }: { href: string; primary?: boolean; children: ReactNode }) {
  return (
    <Link
      href={href}
      className={
        primary
          ? "rounded-md bg-indigo-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-indigo-500"
          : "rounded-md bg-white px-3 py-1.5 text-sm font-medium text-indigo-700 ring-1 ring-indigo-200 hover:bg-indigo-50"
      }
    >
      {children}
    </Link>
  );
}
