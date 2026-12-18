import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { getDictionary, getLocale, t, type Dictionary } from "@/i18n";
import type { Locale } from "@/i18n/config";
import { getCurrentUser } from "@/lib/auth";
import { formatDate } from "@/lib/format";
import type { CheckResult, CheckStatus } from "@/lib/resume/checks";
import { mentionsTechnology, resumeSkills, ResumeData } from "@/lib/resume/schema";
import { marketTechnologies, readReview, type Review } from "@/lib/resume/service";
import { createClient } from "@/lib/supabase/server";
import { formatScore, levelStyles, ScoreBar, scoreLevel } from "../score";
import { DeleteResumeButton, ReviewAgainButton } from "./review-actions";

export const maxDuration = 120;

export async function generateMetadata(): Promise<Metadata> {
  const dict = await getDictionary();
  return { title: dict.cv.title, robots: { index: false } };
}

export default async function CvReviewPage({ params }: PageProps<"/[locale]/cv/[id]">) {
  const locale = await getLocale();
  const dict = await getDictionary(locale);
  return (
    <div className="mx-auto max-w-4xl px-4 py-8">
      <Link href={`/${locale}/cv`} className="text-sm text-indigo-700 hover:underline">
        {dict.cv.review.back}
      </Link>
      <Suspense fallback={<p className="mt-6 text-sm text-slate-500">{dict.jobs.loading}</p>}>
        <ReviewContent params={params} locale={locale} dict={dict} />
      </Suspense>
    </div>
  );
}

async function ReviewContent({
  params,
  locale,
  dict,
}: {
  params: Promise<{ id: string }>;
  locale: Locale;
  dict: Dictionary;
}) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  if (!(await getCurrentUser())) notFound();
  const supabase = await createClient();
  const { data: resume } = await supabase
    .from("resumes")
    .select("*, resume_reviews(*)")
    .eq("id", id)
    .order("created_at", { referencedTable: "resume_reviews", ascending: false })
    .limit(1, { referencedTable: "resume_reviews" })
    .maybeSingle(); // RLS: other users' CVs are not found
  if (!resume) notFound();

  const text = dict.cv;
  const review = resume.resume_reviews[0] ? readReview(resume.resume_reviews[0]) : null;
  const [{ data: versions }, { data: letters }] = await Promise.all([
    supabase
      .from("resume_versions")
      .select("id, job_title, created_at")
      .eq("resume_id", resume.id)
      .order("created_at", { ascending: false })
      .limit(20),
    supabase
      .from("cover_letters")
      .select("id, job_title, company_name, created_at")
      .eq("resume_id", resume.id)
      .order("created_at", { ascending: false })
      .limit(20),
  ]);
  const errors = { ...text.errors };

  return (
    <div className="mt-4 space-y-8">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-2xl font-bold">{resume.title || text.defaultTitle}</h1>
          {resume.role_category && (
            <p className="text-sm text-slate-600">
              {t(text.review.inferred, {
                category: dict.category[resume.role_category],
                seniority: dict.seniority[resume.seniority ?? "unknown"],
              })}
            </p>
          )}
          {review && <p className="text-xs text-slate-500">{t(text.review.reviewedAt, { date: formatDate(review.created_at, locale) ?? "" })}</p>}
        </div>
        <div className="flex flex-wrap items-start gap-2">
          <Link
            href={`/${locale}/cv/${resume.id}/edit`}
            className="rounded-md bg-indigo-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-indigo-500"
          >
            {text.editor.edit}
          </Link>
          <a href={`/${locale}/cv/${resume.id}/export?format=pdf`} className="rounded-md bg-white px-3 py-1.5 text-sm text-slate-700 ring-1 ring-slate-300 hover:bg-slate-50">
            PDF
          </a>
          <a href={`/${locale}/cv/${resume.id}/export?format=docx`} className="rounded-md bg-white px-3 py-1.5 text-sm text-slate-700 ring-1 ring-slate-300 hover:bg-slate-50">
            DOCX
          </a>
          {review && (
            <ReviewAgainButton resumeId={resume.id} locale={locale} label={text.review.again} pendingLabel={text.review.againPending} errors={errors} />
          )}
          <DeleteResumeButton resumeId={resume.id} locale={locale} label={text.review.delete} confirmText={text.review.deleteConfirm} />
        </div>
      </header>

      {review ? (
        <ReviewBody review={review} resume={resume} dict={dict} />
      ) : (
        <div className="space-y-3 rounded-lg border border-amber-200 bg-amber-50 p-5 text-sm text-amber-900">
          <p>{resume.source === "builder" && !resume.raw_text ? text.editor.emptyReviewHint : text.review.missing}</p>
          <ReviewAgainButton
            resumeId={resume.id}
            locale={locale}
            label={text.upload.submit}
            pendingLabel={text.review.againPending}
            errors={errors}
            primary
          />
        </div>
      )}

      <section className="space-y-2">
        <h2 className="text-lg font-semibold">{dict.tailor.list}</h2>
        {versions?.length ? (
          <ul className="divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white">
            {versions.map((version) => (
              <li key={version.id} className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
                <Link href={`/${locale}/cv/${resume.id}/tailored/${version.id}`} className="font-medium text-indigo-700 hover:underline">
                  {version.job_title ?? dict.tailor.title}
                </Link>
                <span className="shrink-0 text-xs text-slate-500">{formatDate(version.created_at, locale)}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-slate-500">{dict.tailor.listEmpty}</p>
        )}
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-semibold">{dict.letters.list}</h2>
        {letters?.length ? (
          <ul className="divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white">
            {letters.map((letter) => (
              <li key={letter.id} className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
                <Link href={`/${locale}/letters/${letter.id}`} className="font-medium text-indigo-700 hover:underline">
                  {[letter.job_title, letter.company_name].filter(Boolean).join(" · ") || dict.letters.title}
                </Link>
                <span className="shrink-0 text-xs text-slate-500">{formatDate(letter.created_at, locale)}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-slate-500">{dict.letters.listEmpty}</p>
        )}
      </section>
    </div>
  );
}

type ResumeWithText = { raw_text: string | null; data: unknown; role_category: string | null };

async function ReviewBody({ review, resume, dict }: { review: Review; resume: ResumeWithText; dict: Dictionary }) {
  const text = dict.cv.review;
  const styles = levelStyles(review.overall);
  const market = await marketTechnologies(resume.role_category as Parameters<typeof marketTechnologies>[0]);
  const parsed = ResumeData.safeParse(resume.data);
  const known = new Set((parsed.success ? resumeSkills(parsed.data) : []).map((skill) => skill.toLowerCase()));
  const hasSkill = (skill: string) => known.has(skill.toLowerCase()) || mentionsTechnology(resume.raw_text ?? "", skill);

  return (
    <>
      <section className="grid gap-6 md:grid-cols-[220px_1fr]">
        <div className={`flex flex-col items-center justify-center rounded-xl p-6 ring-1 ${styles.bg}`}>
          <p className="text-xs uppercase tracking-wide text-slate-500">{text.score}</p>
          <p className={`text-5xl font-bold tabular-nums ${styles.text}`}>{formatScore(review.overall)}</p>
          <p className="text-sm text-slate-500">{text.outOf}</p>
          <p className={`mt-2 text-center text-sm font-medium ${styles.text}`}>{text.levels[scoreLevel(review.overall)]}</p>
        </div>
        <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-5">
          <h2 className="font-semibold">{text.categoriesTitle}</h2>
          {review.categories.map((category) => (
            <div key={category.key} className="space-y-1">
              <div className="flex items-baseline justify-between text-sm">
                <span className="font-medium">{text.categories[category.key]}</span>
                <span className="tabular-nums text-slate-600">{category.score}/5</span>
              </div>
              <ScoreBar score={category.score} />
              <p className="text-sm text-slate-600">{category.summary}</p>
            </div>
          ))}
        </div>
      </section>

      {review.strengths.length > 0 && (
        <section className="space-y-2">
          <h2 className="font-semibold">{text.strengths}</h2>
          <ul className="space-y-1 text-sm text-slate-700">
            {review.strengths.map((strength) => (
              <li key={strength} className="flex gap-2">
                <span className="text-emerald-600" aria-hidden>✓</span>
                <span>{strength}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="space-y-3">
        <h2 className="font-semibold">{text.suggestions}</h2>
        <p className="text-xs text-slate-500">{text.placeholderNote}</p>
        <ol className="space-y-3">
          {review.suggestions.map((suggestion, index) => (
            <li key={index} className="space-y-2 rounded-lg border border-slate-200 bg-white p-4">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span
                  className={`rounded px-1.5 py-0.5 font-medium ${
                    suggestion.priority === "high"
                      ? "bg-red-50 text-red-700"
                      : suggestion.priority === "medium"
                        ? "bg-amber-50 text-amber-700"
                        : "bg-slate-100 text-slate-600"
                  }`}
                >
                  {text.priority[suggestion.priority]}
                </span>
                <span className="text-slate-500">{text.categories[suggestion.category]}</span>
              </div>
              <p className="text-sm">{suggestion.issue}</p>
              {(suggestion.before || suggestion.after) && (
                <div className="grid gap-2 text-sm md:grid-cols-2">
                  {suggestion.before && (
                    <div className="rounded-md bg-red-50/60 p-3">
                      <p className="mb-1 text-xs font-medium text-red-700">{text.before}</p>
                      <p className="whitespace-pre-line text-slate-700">{suggestion.before}</p>
                    </div>
                  )}
                  {suggestion.after && (
                    <div className="rounded-md bg-emerald-50/60 p-3">
                      <p className="mb-1 text-xs font-medium text-emerald-700">{text.after}</p>
                      <p className="whitespace-pre-line text-slate-800">{suggestion.after}</p>
                    </div>
                  )}
                </div>
              )}
            </li>
          ))}
        </ol>
      </section>

      <section className="grid gap-6 md:grid-cols-2">
        <div className="space-y-2">
          <h2 className="font-semibold">{text.checksTitle}</h2>
          <ul className="space-y-1.5 text-sm">
            {review.checks.map((check) => (
              <CheckItem key={check.key} check={check} dict={dict} />
            ))}
          </ul>
        </div>
        {market.technologies.length > 0 && (
          <div className="space-y-2">
            <h2 className="font-semibold">
              {t(text.marketTitle, { category: market.scope ? dict.category[market.scope] : "IT" })}
            </h2>
            <p className="text-xs text-slate-500">{t(text.marketNote, { jobs: market.jobs })}</p>
            <ul className="flex flex-wrap gap-1.5">
              {market.technologies.map(({ technology }) => (
                <li
                  key={technology}
                  className={`rounded-full px-2.5 py-1 text-xs ${
                    hasSkill(technology) ? "bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200" : "bg-slate-100 text-slate-600"
                  }`}
                >
                  {technology}
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>

      <p className="text-xs text-slate-500">{text.aiNote}</p>
    </>
  );
}

const STATUS_ICON: Record<CheckStatus, { icon: string; className: string }> = {
  pass: { icon: "✓", className: "text-emerald-600" },
  warn: { icon: "!", className: "text-amber-600" },
  fail: { icon: "✕", className: "text-red-600" },
};

function CheckItem({ check, dict }: { check: CheckResult; dict: Dictionary }) {
  const messages = dict.cv.checks[check.key];
  const value = Array.isArray(check.value)
    ? check.value
        .map((item) => (dict.cv.sections as Record<string, string>)[item] ?? (dict.cv.personalData as Record<string, string>)[item] ?? item)
        .join(", ")
    : (check.value ?? "");
  const message = messages[check.status] || messages.pass;
  const icon = STATUS_ICON[check.status];
  return (
    <li className="flex gap-2">
      <span className={`w-4 shrink-0 text-center font-bold ${icon.className}`} aria-hidden>
        {icon.icon}
      </span>
      <span>
        <span className="font-medium">{messages.label}:</span> {t(message, { value })}
      </span>
    </li>
  );
}
