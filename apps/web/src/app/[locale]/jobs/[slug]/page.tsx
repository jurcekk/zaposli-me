import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { getDictionary, getLocale, t, type Dictionary } from "@/i18n";
import type { Locale } from "@/i18n/config";
import { TailorButton } from "@/app/[locale]/cv/[id]/tailored/tailor-button";
import { LetterForm } from "@/app/[locale]/letters/letter-form";
import { CheckMatchButton } from "@/app/[locale]/matches/match-buttons";
import { TrackButton } from "@/app/[locale]/tracker/track-button";
import { AiOrb } from "@/components/ai-task";
import { ScoreRing } from "@/components/fx";
import { JobPosting } from "@/components/job-posting";
import { MatchDetails, matchLevel } from "@/components/match-score";
import { AiBadge, Notice, scoreTier, TIER_STYLES } from "@/components/ui";
import { getCurrentUser } from "@/lib/auth";
import { getJob, getJobPosting, type Job } from "@/lib/jobs";
import { primaryResume, readMatch } from "@/lib/matching/service";
import { createClient } from "@/lib/supabase/server";
import { formatDate, formatSalary } from "@/lib/format";

export async function generateMetadata({ params }: PageProps<"/[locale]/jobs/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const job = await getJob(slug);
  if (!job) return {};
  return {
    title: `${job.title} · ${job.company_name}`,
    description: job.summary ?? undefined,
  };
}

export default async function JobPage({ params }: PageProps<"/[locale]/jobs/[slug]">) {
  const locale = await getLocale();
  const dict = await getDictionary(locale);
  return (
    <div className="mx-auto max-w-6xl px-4 py-8 lg:px-8">
      <Link href={`/${locale}/jobs`} className="link text-sm">
        ← {dict.job.back}
      </Link>
      <Suspense fallback={<div className="skeleton mt-6 h-56" />}>
        <JobDetail params={params} locale={locale} dict={dict} />
      </Suspense>
    </div>
  );
}

const SOURCE_NAMES: Record<string, string> = { helloworld: "HelloWorld.rs", infostud: "Poslovi Infostud", joberty: "Joberty" };

function sourceName(source: string, dict: Dictionary) {
  return source === "careers" ? dict.job.careersSource : (SOURCE_NAMES[source] ?? source);
}

async function JobDetail({
  params,
  locale,
  dict,
}: {
  params: Promise<{ slug: string }>;
  locale: Locale;
  dict: Dictionary;
}) {
  const { slug } = await params;
  const job = await getJob(slug);
  if (!job) notFound();

  const salary = formatSalary(job, locale, dict);
  const posted = formatDate(job.posted_at ?? job.first_seen_at, locale);
  const deadline = formatDate(job.valid_through, locale);
  const primaryLink = job.job_links[0];

  return (
    <article className="mt-4 space-y-6">
      <header className="card relative overflow-hidden p-6 sm:p-8">
        <span aria-hidden className="pointer-events-none absolute -right-12 -top-12 size-44 rounded-full bg-brand-100/70" />
        <span aria-hidden className="pointer-events-none absolute -bottom-16 right-24 size-28 rounded-full bg-amber-100/70" />
        <div className="relative space-y-4">
          <div className="space-y-1">
            <h1 className="page-title max-w-3xl">{job.title}</h1>
            <p className="text-lg font-extrabold text-slate-500">{job.company_name}</p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {job.seniority !== "unknown" && <span className="chip bg-violet-100 text-violet-800">{dict.seniority[job.seniority]}</span>}
            <span className="chip bg-brand-100 text-brand-800">{dict.category[job.category]}</span>
            {job.cities.length > 0 && <span className="chip bg-slate-100 text-slate-700">📍 {job.cities.join(", ")}</span>}
            {job.work_mode && <span className="chip bg-sky-100 text-sky-800">{dict.workMode[job.work_mode]}</span>}
            {job.remote_abroad && <span className="chip bg-emerald-100 text-emerald-800">🌍 {dict.jobs.remoteAbroad}</span>}
            {salary && <span className="chip bg-amber-100 text-amber-900">💰 {salary}</span>}
            {posted && <span className="chip bg-slate-100 text-slate-600">🗓️ {t(dict.job.posted, { date: posted })}</span>}
            {deadline && <span className="chip bg-rose-100 text-rose-700">⏰ {t(dict.job.deadline, { date: deadline })}</span>}
          </div>
          {job.technologies.length > 0 && (
            <ul className="flex flex-wrap gap-1.5" aria-label={dict.job.technologies}>
              {job.technologies.map((tech) => (
                <li key={tech} className="rounded-lg border-2 border-slate-100 bg-white px-2 py-0.5 text-xs font-bold text-slate-600">
                  {tech}
                </li>
              ))}
            </ul>
          )}
          <div className="flex flex-wrap items-center gap-3 pt-1">
            {primaryLink && (
              <a href={primaryLink.url} target="_blank" rel="noopener noreferrer nofollow" className="btn btn-primary">
                {dict.job.apply} ↗
              </a>
            )}
            <Suspense fallback={null}>
              <JobTrack jobId={job.id} locale={locale} dict={dict} />
            </Suspense>
            <a href="#ai" className="btn btn-ai btn-sm lg:hidden">
              ✨ {dict.job.jumpToAi}
            </a>
          </div>
        </div>
      </header>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_400px]">
        <section className="card space-y-5 p-6 sm:p-8">
          <h2 className="flex items-center gap-2 text-xl font-black text-slate-800">
            <span aria-hidden>📋</span>
            {dict.job.posting}
          </h2>
          <Suspense fallback={<PostingSkeleton />}>
            <PostingBody job={job} locale={locale} dict={dict} />
          </Suspense>
          <div className="flex flex-wrap items-center gap-2 border-t-2 border-dashed border-slate-100 pt-4 text-sm">
            <span className="font-extrabold text-slate-500">{dict.job.sources}:</span>
            {job.job_links.map((link) => (
              <a key={link.id} href={link.url} target="_blank" rel="noopener noreferrer nofollow" className="chip bg-slate-100 text-slate-700 hover:bg-brand-100 hover:text-brand-800">
                {sourceName(link.source, dict)} ↗
              </a>
            ))}
          </div>
        </section>

        <aside id="ai" className="scroll-mt-20 space-y-4">
          <div className="flex items-center gap-3 px-1">
            <AiOrb size="sm" />
            <div className="min-w-0">
              <h2 className="ai-text text-xl font-black">{dict.job.aiTools}</h2>
              <p className="text-xs font-semibold text-slate-500">{dict.job.aiToolsHint}</p>
            </div>
          </div>
          <Suspense fallback={<div className="ai-card h-40 p-5"><div className="skeleton h-full" /></div>}>
            <JobMatch jobId={job.id} locale={locale} dict={dict} />
          </Suspense>
          <Suspense fallback={null}>
            <JobTailor jobId={job.id} locale={locale} dict={dict} />
          </Suspense>
          <Suspense fallback={null}>
            <JobLetter jobId={job.id} jobLanguage={job.language} locale={locale} dict={dict} />
          </Suspense>
        </aside>
      </div>
    </article>
  );
}

function PostingSkeleton() {
  return (
    <div className="space-y-3" aria-hidden>
      {["w-11/12", "w-full", "w-4/5", "w-2/3", "w-full", "w-3/4"].map((width, i) => (
        <div key={i} className={`skeleton h-4 ${width}`} />
      ))}
    </div>
  );
}

/** The full posting as published; the AI-extracted sections only when the text was never saved. */
async function PostingBody({ job, locale, dict }: { job: Job; locale: Locale; dict: Dictionary }) {
  const posting = await getJobPosting(job.id);
  if (posting) {
    return (
      <>
        <JobPosting content={posting.content} isMarkdown={posting.is_markdown} />
        <p className="flex items-start gap-2 rounded-2xl bg-slate-50 px-4 py-3 text-xs font-semibold text-slate-500">
          <span aria-hidden>📎</span>
          <span>
            {t(dict.job.postingSource, { source: sourceName(posting.source, dict), date: formatDate(posting.fetched_at, locale) ?? "" })}{" "}
            <a href={posting.url} target="_blank" rel="noopener noreferrer nofollow" className="link">
              {dict.job.apply} ↗
            </a>
          </span>
        </p>
      </>
    );
  }
  const sections = [
    { title: dict.job.responsibilities, items: job.responsibilities },
    { title: dict.job.requirements, items: job.requirements },
    { title: dict.job.niceToHave, items: job.nice_to_have },
    { title: dict.job.benefits, items: job.benefits },
  ].filter((section) => section.items.length > 0);
  return (
    <>
      <Notice tone="warning" icon="📄">
        {dict.job.postingMissing}
      </Notice>
      {job.summary && <p className="leading-relaxed text-slate-700">{job.summary}</p>}
      {sections.map((section) => (
        <div key={section.title} className="space-y-2">
          <h3 className="text-lg font-extrabold text-slate-800">{section.title}</h3>
          <ul className="list-disc space-y-1.5 pl-6 text-slate-700 marker:text-brand-500">
            {section.items.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </div>
      ))}
    </>
  );
}

/** The user's match with this job: stored score, a button to score it, or a prompt to add a CV. */
async function JobMatch({ jobId, locale, dict }: { jobId: string; locale: Locale; dict: Dictionary }) {
  const user = await getCurrentUser();
  if (!user) return null;

  const supabase = await createClient();
  const resume = await primaryResume(supabase, user.id);
  if (!resume) {
    return (
      <div className="ai-card space-y-3 p-5">
        <p className="flex items-center gap-2 text-lg font-black text-slate-800">
          <span aria-hidden>🎯</span>
          {dict.job.matchCta}
        </p>
        <p className="text-sm font-semibold text-slate-500">{dict.matches.addCvHint}</p>
        <Link href={`/${locale}/cv`} className="btn btn-ai btn-sm">
          📄 {dict.matches.addCv}
        </Link>
      </div>
    );
  }

  const { data: row } = await supabase
    .from("matches")
    .select("job_id, score, explanation, created_at")
    .eq("resume_id", resume.id)
    .eq("job_id", jobId)
    .maybeSingle();
  if (!row) {
    return (
      <CheckMatchButton
        jobId={jobId}
        locale={locale}
        labels={{ idle: dict.matches.check, errors: dict.matches.errors }}
        title={dict.job.matchCta}
        hint={dict.matches.checkHint}
        ai={dict.ai}
      />
    );
  }
  const match = readMatch(row);
  return (
    <div className="ai-card space-y-4 p-5">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-lg font-black text-slate-800">{dict.matches.jobTitle}</h3>
        <AiBadge />
      </div>
      <div className="flex items-center gap-4">
        <ScoreRing score={match.score} size={92} stroke={9} />
        <span className={`chip ${TIER_STYLES[scoreTier(match.score)].chip}`}>{dict.matches.levels[matchLevel(match.score)]}</span>
      </div>
      <MatchDetails explanation={match.explanation} dict={dict} />
    </div>
  );
}

/** Tailor the primary CV to this job, or open the version made earlier. Users with a CV only. */
async function JobTailor({ jobId, locale, dict }: { jobId: string; locale: Locale; dict: Dictionary }) {
  const user = await getCurrentUser();
  if (!user) return null;
  const supabase = await createClient();
  const resume = await primaryResume(supabase, user.id);
  if (!resume) return null;
  const { data: version } = await supabase
    .from("resume_versions")
    .select("id")
    .eq("resume_id", resume.id)
    .eq("job_id", jobId)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  return (
    <div className="ai-card space-y-3 p-5">
      <p className="flex items-center gap-2 text-lg font-black text-slate-800">
        <span aria-hidden>✂️</span>
        {dict.job.tailorTitle}
      </p>
      <p className="text-sm font-semibold text-slate-500">{dict.tailor.hint}</p>
      {version ? (
        <Link href={`/${locale}/cv/${resume.id}/tailored/${version.id}`} className="btn btn-secondary btn-sm">
          {dict.tailor.open} →
        </Link>
      ) : (
        <TailorButton jobId={jobId} locale={locale} labels={{ button: dict.tailor.button, errors: dict.tailor.errors }} ai={dict.ai} />
      )}
    </div>
  );
}

/** Write a cover letter for this job, or open the newest one. Users with a CV only. */
async function JobLetter({ jobId, jobLanguage, locale, dict }: { jobId: string; jobLanguage: string | null; locale: Locale; dict: Dictionary }) {
  const user = await getCurrentUser();
  if (!user) return null;
  const supabase = await createClient();
  if (!(await primaryResume(supabase, user.id))) return null;
  const { data: letter } = await supabase
    .from("cover_letters")
    .select("id")
    .eq("job_id", jobId)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  const text = dict.letters;
  return (
    <div className="ai-card space-y-3 p-5">
      <p className="flex items-center gap-2 text-lg font-black text-slate-800">
        <span aria-hidden>✉️</span>
        {dict.job.letterTitle}
      </p>
      <p className="text-sm font-semibold text-slate-500">{text.hint}</p>
      {letter ? (
        <Link href={`/${locale}/letters/${letter.id}`} className="btn btn-secondary btn-sm">
          {text.open} →
        </Link>
      ) : (
        <LetterForm jobId={jobId} locale={locale} defaultLanguage={jobLanguage === "en" ? "en" : "sr"} labels={text} ai={dict.ai} />
      )}
    </div>
  );
}

/** Save the job to the application tracker, or show where it is there. */
async function JobTrack({ jobId, locale, dict }: { jobId: string; locale: Locale; dict: Dictionary }) {
  if (!(await getCurrentUser())) return null;
  const supabase = await createClient();
  const { data: application } = await supabase.from("applications").select("status").eq("job_id", jobId).maybeSingle();
  if (application) {
    return (
      <Link href={`/${locale}/tracker`} className="chip bg-emerald-100 text-emerald-800 hover:bg-emerald-200">
        📋 {t(dict.tracker.tracked, { status: dict.tracker.statuses[application.status] })}
      </Link>
    );
  }
  return <TrackButton jobId={jobId} label={`📌 ${dict.tracker.track}`} failed={dict.tracker.failed} />;
}
