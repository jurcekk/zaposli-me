import Link from "next/link";
import { Suspense, type ReactNode } from "react";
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
    <div className="mx-auto max-w-4xl space-y-8 px-4 py-8 lg:px-8">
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
      icon: "🔑",
      done: keyOk,
      title: text.steps.key.title,
      body: keyOk ? text.steps.key.done : text.steps.key.todo,
    },
    {
      icon: "📄",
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
      icon: "🧭",
      done: !!target,
      title: text.steps.target.title,
      body: targetText ? `${target?.source === "cv" ? text.steps.target.fromCv : text.steps.target.current} ${targetText}` : text.steps.target.todo,
      action: { href: `/${locale}/settings#target`, label: target ? text.steps.target.change : text.steps.target.set },
    },
    {
      icon: "🚀",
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
      icon: "🎯",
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
      <Hero dict={dict}>
        <div className="space-y-2 rounded-3xl bg-white/80 p-4 ring-2 ring-brand-100">
          <div className="flex items-center justify-between gap-3 text-sm font-extrabold">
            <span className="text-slate-700">{done === steps.length ? text.cheer.done : done === 0 ? text.cheer.start : text.cheer.middle}</span>
            <span className="shrink-0 text-brand-700">{t(text.progress, { done, total: steps.length })}</span>
          </div>
          <ProgressBar value={done / steps.length} color={done === steps.length ? "success" : "brand"} size="lg" />
        </div>
      </Hero>

      <ol className="relative space-y-4">
        {/* The path between the step nodes */}
        <span aria-hidden className="absolute bottom-10 left-[21px] top-10 w-1.5 rounded-full bg-slate-200 sm:left-[29px]" />
        {steps.map((step, i) => (
          <Step key={step.title} {...step} state={step.done ? "done" : i === current ? "current" : "todo"} nextLabel={text.next} delay={i * 70} />
        ))}
      </ol>

      {!!topMatches?.length && (
        <section className="space-y-3">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="flex items-center gap-2 text-xl font-black text-slate-800">
              <span aria-hidden>🏆</span>
              {text.bestMatches}
            </h2>
            <Link href={`/${locale}/matches`} className="link text-sm">
              {text.allMatches}
            </Link>
          </div>
          <ul className="grid gap-3 sm:grid-cols-2">
            {topMatches.map((match, i) => (
              <li key={match.jobs.slug} className="animate-rise" style={{ animationDelay: `${i * 60}ms` }}>
                <Link
                  href={`/${locale}/jobs/${match.jobs.slug}`}
                  className="card group flex h-full items-center gap-4 p-4 transition-transform hover:-translate-y-0.5 hover:border-brand-300"
                >
                  <ScoreRing score={match.score} size={60} stroke={6} />
                  <div className="min-w-0">
                    <p className="line-clamp-2 font-extrabold leading-snug text-slate-800 group-hover:text-brand-700">{match.jobs.title}</p>
                    <p className="truncate text-sm font-semibold text-slate-500">{match.jobs.company_name}</p>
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

function Hero({ dict, children }: { dict: Dictionary; children?: ReactNode }) {
  return (
    <header className="relative overflow-hidden rounded-[2rem] bg-gradient-to-br from-brand-100 via-sky-50 to-white p-6 ring-2 ring-brand-100 sm:p-8">
      <span aria-hidden className="pointer-events-none absolute right-6 top-6 hidden animate-float text-7xl md:block">
        💼
      </span>
      <span aria-hidden className="pointer-events-none absolute -bottom-10 -right-10 size-40 rounded-full bg-brand-200/40" />
      <div className="relative max-w-2xl space-y-4">
        <h1 className="text-3xl font-black tracking-tight text-slate-900 sm:text-4xl">{dict.home.title}</h1>
        <p className="font-semibold text-slate-600">{dict.home.subtitle}</p>
        {children}
      </div>
    </header>
  );
}

type StepProps = { icon: string; done: boolean; title: string; body: string; action?: { href: string; label: string } };

function Step({
  icon,
  title,
  body,
  action,
  state,
  nextLabel,
  delay,
}: StepProps & { state: "done" | "current" | "todo"; nextLabel: string; delay: number }) {
  const node = {
    done: "bg-emerald-500 text-white shadow-[0_5px_0_var(--color-emerald-700)]",
    current: "bg-brand-500 text-white shadow-[0_5px_0_var(--color-brand-700)]",
    todo: "bg-slate-100 text-slate-400 shadow-[0_5px_0_var(--color-slate-300)]",
  }[state];
  return (
    <li className="relative flex animate-rise items-center gap-3 sm:gap-4" style={{ animationDelay: `${delay}ms` }}>
      <span className="relative shrink-0">
        {state === "current" && <span aria-hidden className="absolute inset-0 animate-pulse-ring rounded-full bg-brand-400" />}
        <span aria-hidden className={`relative flex size-12 items-center justify-center rounded-full text-xl sm:size-16 sm:text-2xl ${node}`}>
          {state === "done" ? "✓" : icon}
        </span>
      </span>
      <div
        className={`card flex min-w-0 flex-1 flex-col items-start gap-3 p-4 sm:flex-row sm:items-center ${state === "current" ? "border-brand-300 ring-4 ring-brand-100" : ""}`}
      >
        <div className="min-w-0 flex-1 self-stretch sm:self-auto">
          {state === "current" && <p className="text-xs font-black uppercase tracking-wide text-brand-600">{nextLabel}</p>}
          <h2 className="text-lg font-black text-slate-800">{title}</h2>
          <p className="text-sm font-semibold text-slate-500">{body}</p>
        </div>
        {action && (
          <Link href={action.href} className={`btn btn-sm ${state === "current" ? "btn-primary" : "btn-secondary"}`}>
            {action.label}
          </Link>
        )}
      </div>
    </li>
  );
}
