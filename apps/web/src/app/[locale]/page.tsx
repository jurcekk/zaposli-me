import Link from "next/link";
import { Suspense } from "react";
import { ArrowRight, Check, Compass, FileText, KeyRound, Radar, Sparkles, Target, Trophy, type LucideIcon } from "lucide-react";
import { ScoreRing } from "@/components/fx";
import { Notice, ProgressBar } from "@/components/ui";
import { getDictionary, getLocale, t, type Dictionary } from "@/i18n";
import type { Locale } from "@/i18n/config";
import { hasOpenAIKey } from "@/lib/ai/client";
import { getCurrentUser } from "@/lib/auth";
import { crawlerState, jobCounts } from "@/lib/crawler";
import { formatDateTime } from "@/lib/format";
import { primaryResume } from "@/lib/matching/service";
import { createClient } from "@/lib/supabase/server";
import { loadTarget } from "@/lib/target";

/** The start page: the few steps from a CV to jobs that fit it, as a path, with where each one stands. */
export default async function HomePage() {
  const locale = await getLocale();
  const dict = await getDictionary(locale);
  return (
    <div className="mx-auto max-w-4xl space-y-8 px-4 py-10 sm:px-6">
      <Suspense fallback={<div className="skeleton h-96" />}>
        <Dashboard locale={locale} dict={dict} />
      </Suspense>
    </div>
  );
}

async function Dashboard({ locale, dict }: { locale: Locale; dict: Dictionary }) {
  const user = await getCurrentUser();
  const text = dict.home;
  if (!user) {
    return (
      <>
        <Hero dict={dict} />
        <Notice tone="warning">{text.noDatabase}</Notice>
      </>
    );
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
          .limit(6)
      : Promise.resolve({ data: null }),
  ]);
  const keyOk = hasOpenAIKey();
  const lastRun = crawler.run;
  const targetText = target
    ? [target.role, ...target.categories.map((c) => dict.category[c]), target.seniority ? dict.seniority[target.seniority] : null]
        .filter(Boolean)
        .join(" · ")
    : null;

  const steps: StepProps[] = [
    {
      icon: KeyRound,
      done: keyOk,
      title: text.steps.key.title,
      body: keyOk ? text.steps.key.done : text.steps.key.todo,
    },
    {
      icon: FileText,
      done: !!resume,
      title: text.steps.cv.title,
      body: resume
        ? review?.overall != null
          ? t(text.steps.cv.score, { score: Number(review.overall).toFixed(1) })
          : text.steps.cv.uploaded
        : text.steps.cv.todo,
      action: { href: resume ? `/${locale}/cv/${resume.id}` : `/${locale}/cv`, label: resume ? text.steps.cv.open : text.steps.cv.upload },
    },
    {
      icon: Compass,
      done: !!target,
      title: text.steps.target.title,
      body: targetText ? `${target?.source === "cv" ? text.steps.target.fromCv : text.steps.target.current} ${targetText}` : text.steps.target.todo,
      action: { href: `/${locale}/settings#target`, label: target ? text.steps.target.change : text.steps.target.set },
    },
    {
      icon: Radar,
      done: jobs.active > 0,
      title: text.steps.crawl.title,
      body: lastRun?.finished_at
        ? t(text.steps.crawl.last, { date: formatDateTime(lastRun.finished_at, locale) ?? "", jobs: jobs.active })
        : jobs.active > 0
          ? t(text.steps.crawl.jobsOnly, { jobs: jobs.active })
          : text.steps.crawl.todo,
      action: { href: `/${locale}/crawler`, label: crawler.running ? text.steps.crawl.running : text.steps.crawl.open },
    },
    {
      icon: Target,
      done: !!topMatches?.length,
      title: text.steps.matches.title,
      body: resume ? text.steps.matches.withCv : text.steps.matches.withoutCv,
      action: { href: `/${locale}/matches`, label: text.steps.matches.open },
    },
  ];
  const done = steps.filter((step) => step.done).length;
  const current = steps.findIndex((step) => !step.done);

  return (
    <>
      <Hero dict={dict} />

      <section aria-labelledby="setup-title" className="card overflow-hidden">
        <div className="space-y-3 border-b border-line px-5 py-4">
          <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
            <h2 id="setup-title" className="section-title">
              {done === steps.length ? text.cheer.done : done === 0 ? text.cheer.start : text.cheer.middle}
            </h2>
            <span className="font-mono text-xs tabular-nums text-fg-subtle">{t(text.progress, { done, total: steps.length })}</span>
          </div>
          <ProgressBar value={done / steps.length} color={done === steps.length ? "success" : "brand"} />
        </div>
        <ol className="divide-y divide-line">
          {steps.map((step, i) => (
            <Step key={step.title} {...step} number={i + 1} state={step.done ? "done" : i === current ? "current" : "todo"} nextLabel={text.next} />
          ))}
        </ol>
      </section>

      {!!topMatches?.length && (
        <section aria-labelledby="best-title" className="space-y-3">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 id="best-title" className="section-title flex items-center gap-2">
              <Trophy aria-hidden className="size-4 text-amber-400" />
              {text.bestMatches}
            </h2>
            <Link href={`/${locale}/matches`} className="link inline-flex items-center gap-1 text-sm">
              {text.allMatches}
              <ArrowRight aria-hidden className="size-3.5" />
            </Link>
          </div>
          <ul className="grid gap-3 sm:grid-cols-2">
            {topMatches.map((match, i) => (
              <li key={match.jobs.slug} className="animate-rise" style={{ animationDelay: `${i * 40}ms` }}>
                <Link
                  href={`/${locale}/jobs/${match.jobs.slug}`}
                  className="card group flex h-full items-center gap-4 p-4 transition-colors hover:border-line-strong hover:bg-raised focus-visible:outline-2 focus-visible:outline-brand-400"
                >
                  <ScoreRing score={match.score} size={52} stroke={4} />
                  <div className="min-w-0">
                    <p className="line-clamp-2 font-medium leading-snug text-fg group-hover:text-brand-300">{match.jobs.title}</p>
                    <p className="truncate text-sm text-fg-muted">{match.jobs.company_name}</p>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}

function Hero({ dict }: { dict: Dictionary }) {
  return (
    <header className="space-y-3 pt-2">
      <p className="chip tone-brand">
        <Sparkles aria-hidden />
        {dict.home.eyebrow}
      </p>
      <h1 className="max-w-2xl text-3xl font-semibold tracking-tight text-balance text-fg sm:text-4xl">{dict.home.title}</h1>
      <p className="max-w-2xl text-fg-muted text-pretty">{dict.home.subtitle}</p>
    </header>
  );
}

type StepProps = { icon: LucideIcon; done: boolean; title: string; body: string; action?: { href: string; label: string } };

function Step({
  icon: Icon,
  number,
  title,
  body,
  action,
  state,
  nextLabel,
}: StepProps & { number: number; state: "done" | "current" | "todo"; nextLabel: string }) {
  return (
    <li className={`relative flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:gap-4 ${state === "current" ? "bg-brand-500/[0.05]" : ""}`}>
      {state === "current" && <span aria-hidden className="absolute inset-y-0 left-0 w-0.5 bg-brand-400" />}
      <div className="flex min-w-0 flex-1 items-start gap-3.5">
        <StepMark state={state} number={number} icon={Icon} />
        <div className="min-w-0 flex-1">
          {state === "current" && <p className="eyebrow mb-0.5 text-brand-300">{nextLabel}</p>}
          <h3 className={`font-medium ${state === "done" ? "text-fg-muted" : "text-fg"}`}>{title}</h3>
          <p className="text-sm text-fg-subtle">{body}</p>
        </div>
      </div>
      {action && (
        <Link href={action.href} className={`btn btn-sm self-start sm:self-auto ${state === "current" ? "btn-primary" : "btn-secondary"}`}>
          {action.label}
          {state === "current" && <ArrowRight aria-hidden />}
        </Link>
      )}
    </li>
  );
}

/** Done: a green check. Current: the step's icon in blue. To do: the step's number. */
function StepMark({ state, number, icon: Icon }: { state: "done" | "current" | "todo"; number: number; icon: LucideIcon }) {
  const base = "flex size-8 shrink-0 items-center justify-center rounded-full";
  if (state === "done")
    return (
      <span aria-hidden className={`${base} bg-emerald-500/15 text-emerald-400 ring-1 ring-inset ring-emerald-400/30`}>
        <Check className="size-4" strokeWidth={2.25} />
      </span>
    );
  if (state === "current")
    return (
      <span aria-hidden className={`${base} bg-brand-500/15 text-brand-300 ring-1 ring-inset ring-brand-400/40`}>
        <Icon className="size-4" strokeWidth={1.75} />
      </span>
    );
  return (
    <span aria-hidden className={`${base} font-mono text-xs text-fg-subtle ring-1 ring-inset ring-line-strong`}>
      {number}
    </span>
  );
}
