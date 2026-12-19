import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ArrowRight, Briefcase, Building2, Check, Circle, CircleCheck, LoaderCircle, Radar, Terminal, X, type LucideIcon } from "lucide-react";
import { getDictionary, getLocale, t, type Dictionary } from "@/i18n";
import type { Locale } from "@/i18n/config";
import { getCurrentUser } from "@/lib/auth";
import { companyCounts, crawlerState, jobCounts, RUN_STEPS, runStats, type CrawlRun, type RunStep } from "@/lib/crawler";
import { formatDateTime } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { loadTarget, type Target } from "@/lib/target";
import { RunControls } from "./run-controls";
import { CountUp } from "@/components/fx";
import { IconTile, PageHeader } from "@/components/ui";

export default async function CrawlerPage() {
  const locale = await getLocale();
  const dict = await getDictionary(locale);
  return (
    <div className="space-y-6">
      <PageHeader icon={Radar} color="brand" title={dict.crawler.title} subtitle={dict.crawler.subtitle} />
      <Suspense fallback={<div className="skeleton h-64" />}>
        <Crawler locale={locale} dict={dict} />
      </Suspense>
    </div>
  );
}

function targetSummary(target: Target, dict: Dictionary): string {
  return [target.role, ...target.categories.map((c) => dict.category[c]), target.seniority ? dict.seniority[target.seniority] : null]
    .filter(Boolean)
    .join(" · ");
}

async function Crawler({ locale, dict }: { locale: Locale; dict: Dictionary }) {
  const user = await getCurrentUser();
  if (!user) notFound();
  const [target, state, jobs, companies] = await Promise.all([
    loadTarget(await createClient(), user.id),
    crawlerState(),
    jobCounts(),
    companyCounts(),
  ]);
  const text = dict.crawler;
  const run = state.run;
  const stats = run ? runStats(run) : null;

  return (
    <>
      <section className="card space-y-4 p-5">
        <div className="text-sm">
          {target ? (
            <p>
              <span className="text-fg-subtle">{target.source === "cv" ? text.targetFromCv : text.target}</span>{" "}
              <span className="font-medium text-fg">{targetSummary(target, dict)}</span>{" "}
              <Link href={`/${locale}/settings#target`} className="link">
                {text.changeTarget}
              </Link>
            </p>
          ) : (
            <p className="rounded-lg border border-amber-400/25 bg-amber-500/[0.07] px-3 py-2 text-amber-100">
              {text.noTarget}{" "}
              <Link href={`/${locale}/settings#target`} className="font-medium text-amber-200 underline underline-offset-2 hover:text-white">
                {text.setTarget}
              </Link>{" "}
              ·{" "}
              <Link href={`/${locale}/cv`} className="font-medium text-amber-200 underline underline-offset-2 hover:text-white">
                {text.uploadCv}
              </Link>
            </p>
          )}
          <p className="mt-2 text-xs text-fg-subtle">{text.costNote}</p>
        </div>
        <RunControls
          running={state.running}
          canStart={!!target}
          labels={{ start: text.start, starting: text.starting, stop: text.stop, running: text.running, errors: text.errors }}
        />
      </section>

      {run && stats && (
        <section className="card space-y-4 p-5">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="section-title">{state.running ? text.currentRun : text.lastRun}</h2>
            <p className="font-mono text-xs text-fg-subtle">
              {formatDateTime(run.started_at, locale)}
              {run.finished_at && ` – ${formatDateTime(run.finished_at, locale)}`}
            </p>
          </div>
          <RunOutcome run={run} running={state.running} dict={dict} locale={locale} />
          <Steps current={stats.step ?? "start"} running={state.running} failed={!state.running && run.status !== "ok"} dict={dict} />
          {state.steps.length > 0 && (
            <ul className="divide-y divide-line rounded-lg border border-line text-sm">
              {state.steps.map((step) => (
                <li key={step.id} className="flex flex-wrap gap-x-3 px-3 py-2">
                  <span className="font-medium text-fg">{text.sources[step.source as keyof typeof text.sources] ?? step.source}</span>
                  <span className="text-fg-muted">
                    {step.error ? <span className="text-rose-300">{step.error}</span> : <SourceStats stats={step.stats} dict={dict} />}
                  </span>
                </li>
              ))}
            </ul>
          )}
          {state.log.length > 0 && (
            <details className="text-sm" open={state.running}>
              <summary className="flex cursor-pointer items-center gap-2 text-fg-muted transition-colors hover:text-fg">
                <Terminal aria-hidden className="size-4" />
                {text.log}
              </summary>
              <pre className="mt-2 max-h-72 overflow-auto rounded-lg border border-line bg-canvas p-3 font-mono text-xs leading-relaxed text-fg-muted">
                {state.log.join("\n")}
              </pre>
            </details>
          )}
        </section>
      )}

      <section className="grid gap-4 sm:grid-cols-3">
        <Stat icon={Briefcase} label={text.activeJobs} value={jobs.active} href={`/${locale}/jobs`} />
        <Stat icon={CircleCheck} label={text.approvedCompanies} value={companies.approved} href={`/${locale}/crawler/companies?status=approved`} />
        <Stat icon={Building2} label={text.suggestedCompanies} value={companies.suggested} href={`/${locale}/crawler/companies?status=suggested`} />
      </section>
      <p className="text-xs text-fg-subtle">
        {jobs.bySource
          .filter(({ count }) => count > 0)
          .map(({ source, count }) => `${text.sources[source]}: ${count}`)
          .join(" · ")}
      </p>
    </>
  );
}

function RunOutcome({ run, running, dict, locale }: { run: CrawlRun; running: boolean; dict: Dictionary; locale: Locale }) {
  const text = dict.crawler;
  if (running) return null;
  if (run.status === "running" || run.error === "interrupted") return <p className="text-sm text-amber-300">{text.interrupted}</p>;
  if (run.error === "stopped") return <p className="text-sm text-amber-300">{text.stopped}</p>;
  if (run.error === "no_target") return <p className="text-sm text-rose-300">{text.errors.no_target}</p>;
  if (run.error === "uv not found") return <p className="text-sm text-rose-300">{text.errors.no_uv}</p>;
  const stats = runStats(run);
  const processed = (stats.process ?? {}) as Record<string, unknown>;
  const num = (value: unknown) => (typeof value === "number" ? value : 0);
  return (
    <div className="space-y-2 text-sm text-fg-muted">
      {run.error && <p className="text-rose-300">{run.error === "openai" ? text.openaiStopped : `${text.error}: ${run.error}`}</p>}
      <p>
        {t(text.summary, {
          jobs: num(processed.jobs),
          offTarget: num(processed.off_target) + num(stats.skipped_off_target),
          rejected: num(processed.rejected),
        })}
      </p>
      {num(processed.jobs) > 0 && (
        <Link href={`/${locale}/matches`} className="link inline-flex items-center gap-1">
          {text.seeMatches}
          <ArrowRight aria-hidden className="size-3.5" />
        </Link>
      )}
    </div>
  );
}

function Steps({ current, running, failed, dict }: { current: RunStep; running: boolean; failed: boolean; dict: Dictionary }) {
  const text = dict.crawler;
  const shown = RUN_STEPS.filter((step) => step !== "start" && step !== "done" && step !== "jooble");
  const index = RUN_STEPS.indexOf(current);
  return (
    <ol className="flex flex-wrap gap-1.5">
      {shown.map((step) => {
        const position = RUN_STEPS.indexOf(step);
        const done = current === "done" || position < index;
        const active = running && step === current;
        const stepFailed = failed && step === current;
        const style = active ? "tone-brand" : done ? "tone-success" : stepFailed ? "tone-danger" : "text-fg-subtle";
        return (
          <li key={step} className={`chip ${style}`}>
            {active ? (
              <LoaderCircle aria-hidden className="animate-spin" />
            ) : done ? (
              <Check aria-hidden />
            ) : stepFailed ? (
              <X aria-hidden />
            ) : (
              <Circle aria-hidden />
            )}
            {text.steps[step as keyof typeof text.steps]}
          </li>
        );
      })}
    </ol>
  );
}

function SourceStats({ stats, dict }: { stats: unknown; dict: Dictionary }) {
  if (!stats || typeof stats !== "object") return null;
  const labels = dict.crawler.stats as Record<string, string>;
  return (
    <>
      {Object.entries(stats as Record<string, unknown>)
        .filter(([key, value]) => typeof value === "number" && value > 0 && labels[key])
        .map(([key, value]) => `${labels[key]} ${value}`)
        .join(" · ") || "–"}
    </>
  );
}

function Stat({ icon, label, value, href }: { icon: LucideIcon; label: string; value: number; href: string }) {
  return (
    <Link
      href={href}
      className="card group flex items-center gap-4 p-4 transition-colors hover:border-line-strong hover:bg-raised focus-visible:outline-2 focus-visible:outline-brand-400"
    >
      <IconTile icon={icon} color="slate" />
      <div>
        <p className="text-xs font-medium text-fg-subtle">{label}</p>
        <p className="font-mono text-2xl font-medium tabular-nums tracking-tight text-fg">
          <CountUp value={value} />
        </p>
      </div>
    </Link>
  );
}
