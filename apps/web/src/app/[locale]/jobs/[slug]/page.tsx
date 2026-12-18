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
import { MatchBadge, MatchDetails, matchLevel } from "@/components/match-score";
import { getCurrentUser } from "@/lib/auth";
import { getJob } from "@/lib/jobs";
import { primaryResume, readMatch } from "@/lib/matching/service";
import { createClient } from "@/lib/supabase/server";
import { formatDate, formatSalary } from "@/lib/format";

// Tailoring a CV (a Server Action on this page) uses the larger model
export const maxDuration = 120;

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
    <div className="mx-auto max-w-4xl px-4 py-8">
      <Link href={`/${locale}/jobs`} className="text-sm text-slate-500 hover:text-slate-900">
        ← {dict.job.back}
      </Link>
      <Suspense fallback={<p className="mt-6 text-sm text-slate-500">{dict.jobs.loading}</p>}>
        <JobDetail params={params} locale={locale} dict={dict} />
      </Suspense>
    </div>
  );
}

function Section({ title, items }: { title: string; items: string[] }) {
  if (items.length === 0) return null;
  return (
    <section className="space-y-2">
      <h2 className="font-semibold text-slate-900">{title}</h2>
      <ul className="list-disc space-y-1 pl-5 text-slate-700">
        {items.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
    </section>
  );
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
      <header className="space-y-2 rounded-lg border border-slate-200 bg-white p-6">
        <h1 className="text-2xl font-bold text-slate-900">{job.title}</h1>
        <p className="text-lg text-slate-700">{job.company_name}</p>
        <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-slate-500">
          {job.cities.length > 0 && <span>{job.cities.join(", ")}</span>}
          {job.work_mode && <span>{dict.workMode[job.work_mode]}</span>}
          {job.seniority !== "unknown" && <span>{dict.seniority[job.seniority]}</span>}
          <span>{dict.category[job.category]}</span>
          {salary && <span className="font-medium text-slate-700">{salary}</span>}
          {posted && <span>{posted}</span>}
          {deadline && <span>{deadline}</span>}
        </div>
        <div className="flex flex-wrap items-center gap-3 pt-3">
        {primaryLink && (
          <a
            href={primaryLink.url}
            target="_blank"
            rel="noopener noreferrer nofollow"
            className="inline-block rounded-md bg-indigo-600 px-4 py-2 font-medium text-white hover:bg-indigo-500"
          >
            {dict.job.apply} ↗
          </a>
        )}
        <Suspense fallback={null}>
          <JobTrack jobId={job.id} locale={locale} dict={dict} />
        </Suspense>
        </div>
      </header>

      <div className="grid gap-6 md:grid-cols-[1fr_260px]">
        <div className="space-y-6 rounded-lg border border-slate-200 bg-white p-6">
          {job.summary && (
            <section className="space-y-2">
              <h2 className="font-semibold text-slate-900">{dict.job.summary}</h2>
              <p className="text-slate-700">{job.summary}</p>
            </section>
          )}
          <Section title={dict.job.responsibilities} items={job.responsibilities} />
          <Section title={dict.job.requirements} items={job.requirements} />
          <Section title={dict.job.niceToHave} items={job.nice_to_have} />
          <Section title={dict.job.benefits} items={job.benefits} />
          <p className="text-xs text-slate-400">{dict.job.aiNote}</p>
        </div>
        <aside className="space-y-4">
          {job.technologies.length > 0 && (
            <div className="rounded-lg border border-slate-200 bg-white p-4">
              <h2 className="mb-2 text-sm font-semibold">{dict.job.technologies}</h2>
              <ul className="flex flex-wrap gap-1.5">
                {job.technologies.map((tech) => (
                  <li key={tech} className="rounded bg-indigo-50 px-1.5 py-0.5 text-xs text-indigo-700">
                    {tech}
                  </li>
                ))}
              </ul>
            </div>
          )}
          <Suspense fallback={<div className="h-24 rounded-lg border border-indigo-200 bg-indigo-50" />}>
            <JobMatch jobId={job.id} slug={job.slug} locale={locale} dict={dict} />
          </Suspense>
          <Suspense fallback={null}>
            <JobTailor jobId={job.id} locale={locale} dict={dict} />
          </Suspense>
          <Suspense fallback={null}>
            <JobLetter jobId={job.id} jobLanguage={job.language} locale={locale} dict={dict} />
          </Suspense>
          <div className="rounded-lg border border-slate-200 bg-white p-4 text-sm">
            <h2 className="mb-2 font-semibold">{dict.job.sources}</h2>
            <ul className="space-y-1">
              {job.job_links.map((link) => (
                <li key={link.id}>
                  <a href={link.url} target="_blank" rel="noopener noreferrer nofollow" className="text-indigo-700 hover:underline">
                    {link.source === "careers" ? dict.job.careersSource : link.source} ↗
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </aside>
      </div>
    </article>
  );
}

/** The signed-in user's match with this job: stored score, a button to score it, or a sign-in prompt. */
async function JobMatch({ jobId, slug, locale, dict }: { jobId: string; slug: string; locale: Locale; dict: Dictionary }) {
  const user = await getCurrentUser();
  const box = "rounded-lg border border-indigo-200 bg-indigo-50 p-4 text-sm";
  const prompt = (href: string, label: string, hint: string) => (
    <div className={box}>
      <p className="font-semibold text-indigo-900">{dict.job.matchCta}</p>
      <p className="mt-1 text-indigo-800">{hint}</p>
      <Link href={href} className="mt-3 inline-block rounded-md bg-indigo-600 px-3 py-1.5 font-medium text-white hover:bg-indigo-500">
        {label}
      </Link>
    </div>
  );
  if (!user) return prompt(`/${locale}/login?next=${encodeURIComponent(`/${locale}/jobs/${slug}`)}`, dict.matches.signIn, dict.job.matchHint);

  const supabase = await createClient();
  const resume = await primaryResume(supabase, user.id);
  if (!resume) return prompt(`/${locale}/cv`, dict.matches.addCv, dict.matches.addCvHint);

  const { data: row } = await supabase
    .from("matches")
    .select("job_id, score, explanation, created_at")
    .eq("resume_id", resume.id)
    .eq("job_id", jobId)
    .maybeSingle();
  if (!row) {
    return (
      <div className={box}>
        <p className="font-semibold text-indigo-900">{dict.job.matchCta}</p>
        <p className="mt-1 mb-3 text-indigo-800">{dict.matches.checkHint}</p>
        <CheckMatchButton
          jobId={jobId}
          locale={locale}
          labels={{ idle: dict.matches.check, pending: dict.matches.checking, errors: dict.matches.errors }}
        />
      </div>
    );
  }
  const match = readMatch(row);
  return (
    <div className="space-y-3 rounded-lg border border-slate-200 bg-white p-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-semibold">{dict.matches.jobTitle}</h2>
        <MatchBadge score={match.score} />
      </div>
      <p className="text-xs font-medium text-slate-500">{dict.matches.levels[matchLevel(match.score)]}</p>
      <MatchDetails explanation={match.explanation} dict={dict} />
    </div>
  );
}

/** Tailor the primary CV to this job, or open the version made earlier. Signed-in users with a CV only. */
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
    <div className="space-y-2 rounded-lg border border-slate-200 bg-white p-4 text-sm">
      <p className="text-slate-600">{dict.tailor.hint}</p>
      {version ? (
        <Link
          href={`/${locale}/cv/${resume.id}/tailored/${version.id}`}
          className="inline-block rounded-md bg-indigo-600 px-3 py-1.5 font-medium text-white hover:bg-indigo-500"
        >
          {dict.tailor.open}
        </Link>
      ) : (
        <TailorButton jobId={jobId} locale={locale} labels={{ button: dict.tailor.button, pending: dict.tailor.pending, errors: dict.tailor.errors }} />
      )}
    </div>
  );
}

/** Write a cover letter for this job, or open the newest one. Signed-in users with a CV only. */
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
    <div className="space-y-2 rounded-lg border border-slate-200 bg-white p-4 text-sm">
      <p className="text-slate-600">{text.hint}</p>
      {letter ? (
        <Link
          href={`/${locale}/letters/${letter.id}`}
          className="inline-block rounded-md bg-white px-3 py-1.5 font-medium text-indigo-700 ring-1 ring-indigo-300 hover:bg-indigo-50"
        >
          {text.open}
        </Link>
      ) : (
        <LetterForm jobId={jobId} locale={locale} defaultLanguage={jobLanguage === "en" ? "en" : "sr"} labels={text} />
      )}
    </div>
  );
}

/** Save the job to the application tracker, or show where it is there. Signed-in users only. */
async function JobTrack({ jobId, locale, dict }: { jobId: string; locale: Locale; dict: Dictionary }) {
  if (!(await getCurrentUser())) return null;
  const supabase = await createClient();
  const { data: application } = await supabase.from("applications").select("status").eq("job_id", jobId).maybeSingle();
  if (application) {
    return (
      <Link href={`/${locale}/tracker`} className="text-sm text-indigo-700 hover:underline">
        {t(dict.tracker.tracked, { status: dict.tracker.statuses[application.status] })}
      </Link>
    );
  }
  return <TrackButton jobId={jobId} label={dict.tracker.track} failed={dict.tracker.failed} />;
}
