import Link from "next/link";
import { Suspense } from "react";
import { ArrowRight, Briefcase, Building2, Check, Circle, CircleCheck, LoaderCircle, Radar, Terminal, X, type LucideIcon } from "lucide-react";
import { getDictionary, getLocale, t, type Dictionary } from "@/i18n";
import type { Locale } from "@/i18n/config";
import { companyCounts, crawlerState, JOB_SOURCES, jobCounts, runStats, sourceChoice, type CrawlRun, type RunStep } from "@/lib/crawler";
import { errorKind } from "@/lib/errors";
import { formatDateTime } from "@/lib/format";
import { PrimarySelect } from "@/app/[locale]/cv/primary-cv";
import { resumeOptions } from "@/lib/resume/options";
import { loadTarget, type Target } from "@/lib/target";
import { RunControls } from "./run-controls";
import { ErrorNotice, StoredError } from "@/components/error-notice";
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
  const [target, state, jobs, companies, sources, resumes] = await Promise.all([
    loadTarget(), crawlerState(), jobCounts(), companyCounts(), sourceChoice(), resumeOptions(locale, dict),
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
        </div>
        {resumes.length > 1 && <PrimarySelect resumes={resumes} label={dict.cv.list.primarySelect} hint={dict.cv.list.primaryHint} />}
        <RunControls
          running={state.running}
          canStart={!!target}
          sources={sources.available.map((source) => ({ value: source, label: text.sources[source] }))}
          initial={sources.chosen}
          labels={{
            choose: text.choose, start: text.start, starting: text.starting, stop: text.stop, running: text.running, errors: text.errors,
          }}
        />
        <p className="text-xs text-fg-subtle">{text.costNote}</p>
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
          <Steps run={run} running={state.running} sourceRuns={state.steps} dict={dict} />
          {state.steps.length > 0 && (
            <ul className="divide-y divide-line rounded-lg border border-line text-sm">
              {state.steps.map((step) => (
                <SourceRun key={step.id} run={step} dict={dict} />
              ))}
            </ul>
          )}
          {state.log.length > 0 && (
            <details className="text-sm">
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

      <section className="grid grid-cols-1 gap-4 sm:grid-cols-3">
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
  if (run.error === "no_target" || run.error === "no_sources") return <ErrorNotice>{text.errors[run.error]}</ErrorNotice>;
  if (run.error === "uv not found") return <ErrorNotice>{text.errors.no_uv}</ErrorNotice>;
  const stats = runStats(run);
  const processed = (stats.process ?? {}) as Record<string, unknown>;
  const num = (value: unknown) => (typeof value === "number" ? value : 0);
  return (
    <div className="space-y-2 text-sm text-fg-muted">
      {run.error === "openai" ? (
        <ErrorNotice>{text.openaiStopped}</ErrorNotice>
      ) : (
        run.error && <ErrorNotice detail={run.error} dict={dict}>{dict.errors.kinds[errorKind(run.error)]}</ErrorNotice>
      )}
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

/** The run's steps as chips: the sources it reads, then processing and expiry. */
function Steps({ run, running, sourceRuns, dict }: { run: CrawlRun; running: boolean; sourceRuns: CrawlRun[]; dict: Dictionary }) {
  const { step: current = "start", sources = JOB_SOURCES.filter((source) => source !== "jooble") } = runStats(run);
  const shown: Exclude<RunStep, "start" | "done">[] = [...sources, "process", "expire"];
  const index = current === "done" ? shown.length : shown.findIndex((step) => step === current);
  return (
    <ol className="flex flex-wrap gap-1.5">
      {shown.map((step, position) => {
        const active = running && position === index;
        // The run goes on when one source fails, so a source's own outcome counts too
        const failed =
          sourceRuns.some((source) => source.source === step && source.error) || (!running && run.status !== "ok" && position === index);
        const done = !failed && position < index;
        return (
          <li key={step} className={`chip ${failed ? "tone-danger" : active ? "tone-brand" : done ? "tone-success" : "text-fg-subtle"}`}>
            {failed ? (
              <X aria-hidden />
            ) : active ? (
              <LoaderCircle aria-hidden className="animate-spin" />
            ) : done ? (
              <Check aria-hidden />
            ) : (
              <Circle aria-hidden />
            )}
            {dict.crawler.steps[step]}
          </li>
        );
      })}
    </ol>
  );
}

/** One source of the run: what it has read so far, and why it failed if it did. */
function SourceRun({ run, dict }: { run: CrawlRun; dict: Dictionary }) {
  const text = dict.crawler;
  const summary = sourceSummary(run, dict);
  const halted = run.error === "interrupted" || run.error === "stopped";
  return (
    <li className="flex flex-wrap gap-x-3 gap-y-1 px-3 py-2">
      <span className="font-medium text-fg">{text.sources[run.source as keyof typeof text.sources] ?? run.source}</span>
      <div className="min-w-0 flex-1 text-fg-muted">
        {(summary || !run.error) && <p>{summary || "–"}</p>}
        {halted ? <p className="text-amber-300">{text.halted}</p> : run.error && <StoredError error={run.error} dict={dict} />}
      </div>
    </li>
  );
}

function sourceSummary(run: CrawlRun, dict: Dictionary): string {
  const text = dict.crawler;
  const labels = text.stats as Record<string, string>;
  const { page, pages, ...counts } = runStats(run);
  const reading =
    typeof page !== "number" ? null
    : run.status === "ok" ? `${labels.pages} ${page}`
    : typeof pages === "number" ? t(text.page, { page, pages }) // running, or where it stopped
    : t(text.pageUnknown, { page });
  return [
    reading,
    ...Object.entries(counts)
      .filter(([key, value]) => typeof value === "number" && value > 0 && labels[key])
      .map(([key, value]) => `${labels[key]} ${value}`),
  ]
    .filter(Boolean)
    .join(" · ");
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
