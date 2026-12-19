import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Banknote,
  BookmarkCheck,
  Calendar,
  Clock,
  ExternalLink,
  FileText,
  Globe,
  Mail,
  MapPin,
  Paperclip,
  Scissors,
  Sparkles,
  Target,
} from "lucide-react";
import { getDictionary, getLocale, t, type Dictionary } from "@/i18n";
import type { Locale } from "@/i18n/config";
import { TailorButton } from "@/app/[locale]/cv/[id]/tailored/tailor-button";
import { LetterForm } from "@/app/[locale]/letters/letter-form";
import { CheckMatchButton } from "@/app/[locale]/matches/match-buttons";
import { TrackButton } from "@/app/[locale]/tracker/track-button";
import { AiOrb } from "@/components/ai-task";
import { ScoreRing } from "@/components/fx";
import { JobPosting } from "@/components/job-posting";
import { CATEGORY_ICONS, WORK_MODE_ICONS } from "@/components/job-card";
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
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      <Link href={`/${locale}/jobs`} className="inline-flex items-center gap-1.5 text-sm text-fg-muted transition-colors hover:text-fg">
        <ArrowLeft aria-hidden className="size-4" />
        {dict.job.back}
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
  const CategoryIcon = CATEGORY_ICONS[job.category];
  const ModeIcon = job.work_mode ? WORK_MODE_ICONS[job.work_mode] : null;

  return (
    <article className="mt-5 space-y-6">
      <header className="card space-y-5 p-5 sm:p-7">
        <div className="flex items-start gap-4">
          <span
            aria-hidden
            className="hidden size-12 shrink-0 items-center justify-center rounded-xl bg-raised text-lg font-semibold text-fg-muted ring-1 ring-inset ring-line sm:flex"
          >
            {job.company_name.trim().charAt(0).toUpperCase()}
          </span>
          <div className="min-w-0 space-y-1">
            <h1 className="page-title max-w-3xl sm:text-[1.75rem] sm:leading-9">{job.title}</h1>
            <p className="text-fg-muted">{job.company_name}</p>
          </div>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {job.seniority !== "unknown" && <span className="chip text-fg">{dict.seniority[job.seniority]}</span>}
          <span className="chip">
            {CategoryIcon && <CategoryIcon aria-hidden />}
            {dict.category[job.category]}
          </span>
          {job.cities.length > 0 && (
            <span className="chip">
              <MapPin aria-hidden />
              {job.cities.join(", ")}
            </span>
          )}
          {job.work_mode && (
            <span className="chip">
              {ModeIcon && <ModeIcon aria-hidden />}
              {dict.workMode[job.work_mode]}
            </span>
          )}
          {job.remote_abroad && (
            <span className="chip tone-brand">
              <Globe aria-hidden />
              {dict.jobs.remoteAbroad}
            </span>
          )}
          {salary && (
            <span className="chip tone-success">
              <Banknote aria-hidden />
              {salary}
            </span>
          )}
          {posted && (
            <span className="chip">
              <Calendar aria-hidden />
              {t(dict.job.posted, { date: posted })}
            </span>
          )}
          {deadline && (
            <span className="chip tone-warning">
              <Clock aria-hidden />
              {t(dict.job.deadline, { date: deadline })}
            </span>
          )}
        </div>
        {job.technologies.length > 0 && (
          <ul className="flex flex-wrap gap-1" aria-label={dict.job.technologies}>
            {job.technologies.map((tech) => (
              <li key={tech} className="rounded px-1.5 py-0.5 font-mono text-xs text-fg-muted ring-1 ring-inset ring-line">
                {tech}
              </li>
            ))}
          </ul>
        )}
        <div className="flex flex-wrap items-center gap-2 border-t border-line pt-5">
          {primaryLink && (
            <a href={primaryLink.url} target="_blank" rel="noopener noreferrer nofollow" className="btn btn-primary">
              {dict.job.apply}
              <ExternalLink aria-hidden />
            </a>
          )}
          <Suspense fallback={null}>
            <JobTrack jobId={job.id} locale={locale} dict={dict} />
          </Suspense>
          <a href="#ai" className="btn btn-ai lg:hidden">
            <Sparkles aria-hidden />
            {dict.job.jumpToAi}
          </a>
        </div>
      </header>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_400px]">
        <section className="card space-y-5 p-5 sm:p-7">
          <h2 className="section-title flex items-center gap-2">
            <FileText aria-hidden className="size-4 text-fg-subtle" />
            {dict.job.posting}
          </h2>
          <Suspense fallback={<PostingSkeleton />}>
            <PostingBody job={job} locale={locale} dict={dict} />
          </Suspense>
          <div className="flex flex-wrap items-center gap-2 border-t border-line pt-4 text-sm">
            <span className="text-fg-subtle">{dict.job.sources}:</span>
            {job.job_links.map((link) => (
              <a
                key={link.id}
                href={link.url}
                target="_blank"
                rel="noopener noreferrer nofollow"
                className="chip transition-colors hover:text-fg hover:shadow-[inset_0_0_0_1px_var(--color-line-strong)]"
              >
                {sourceName(link.source, dict)}
                <ExternalLink aria-hidden />
              </a>
            ))}
          </div>
        </section>

        <aside id="ai" className="scroll-mt-20 space-y-3 lg:sticky lg:top-[4.5rem]">
          <div className="flex items-center gap-3 px-1">
            <AiOrb size="sm" />
            <div className="min-w-0">
              <h2 className="section-title">{dict.job.aiTools}</h2>
              <p className="text-xs text-fg-subtle">{dict.job.aiToolsHint}</p>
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
        <p className="flex items-start gap-2 rounded-lg bg-raised px-4 py-3 text-xs text-fg-subtle">
          <Paperclip aria-hidden className="size-3.5 shrink-0" />
          <span>
            {t(dict.job.postingSource, { source: sourceName(posting.source, dict), date: formatDate(posting.fetched_at, locale) ?? "" })}{" "}
            <a href={posting.url} target="_blank" rel="noopener noreferrer nofollow" className="link inline-flex items-center gap-1">
              {dict.job.apply}
              <ExternalLink aria-hidden className="size-3" />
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
      <Notice tone="warning" icon={FileText}>
        {dict.job.postingMissing}
      </Notice>
      {job.summary && <p className="leading-relaxed text-fg-muted">{job.summary}</p>}
      {sections.map((section) => (
        <div key={section.title} className="space-y-2">
          <h3 className="font-semibold text-fg">{section.title}</h3>
          <ul className="list-disc space-y-1.5 pl-6 text-fg-muted marker:text-fg-subtle">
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
        <p className="section-title flex items-center gap-2">
          <Target aria-hidden className="size-4 text-violet-300" />
          {dict.job.matchCta}
        </p>
        <p className="text-sm text-fg-muted">{dict.matches.addCvHint}</p>
        <Link href={`/${locale}/cv`} className="btn btn-ai btn-sm">
          <FileText aria-hidden />
          {dict.matches.addCv}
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
        <h3 className="section-title">{dict.matches.jobTitle}</h3>
        <AiBadge />
      </div>
      <div className="flex items-center gap-4">
        <ScoreRing score={match.score} size={80} stroke={6} />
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
      <p className="section-title flex items-center gap-2">
        <Scissors aria-hidden className="size-4 text-violet-300" />
        {dict.job.tailorTitle}
      </p>
      <p className="text-sm text-fg-muted">{dict.tailor.hint}</p>
      {version ? (
        <Link href={`/${locale}/cv/${resume.id}/tailored/${version.id}`} className="btn btn-secondary btn-sm">
          {dict.tailor.open}
          <ArrowRight aria-hidden />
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
      <p className="section-title flex items-center gap-2">
        <Mail aria-hidden className="size-4 text-violet-300" />
        {dict.job.letterTitle}
      </p>
      <p className="text-sm text-fg-muted">{text.hint}</p>
      {letter ? (
        <Link href={`/${locale}/letters/${letter.id}`} className="btn btn-secondary btn-sm">
          {text.open}
          <ArrowRight aria-hidden />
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
      <Link href={`/${locale}/tracker`} className="btn btn-success">
        <BookmarkCheck aria-hidden />
        {t(dict.tracker.tracked, { status: dict.tracker.statuses[application.status] })}
      </Link>
    );
  }
  return <TrackButton jobId={jobId} label={dict.tracker.track} failed={dict.tracker.failed} />;
}
