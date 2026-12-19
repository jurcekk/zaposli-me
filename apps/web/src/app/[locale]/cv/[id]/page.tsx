import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { CheckItem } from "@/components/check-item";
import { CountUp } from "@/components/fx";
import { AiBadge, IconTile, Stars } from "@/components/ui";
import { getDictionary, getLocale, t, type Dictionary } from "@/i18n";
import type { Locale } from "@/i18n/config";
import { getCurrentUser } from "@/lib/auth";
import { formatDate } from "@/lib/format";
import { mentionsTechnology, resumeSkills, ResumeData } from "@/lib/resume/schema";
import { marketTechnologies, readReview, type Review } from "@/lib/resume/service";
import { createClient } from "@/lib/supabase/server";
import { levelStyles, ScoreBar, scoreLevel } from "../score";
import { DeleteResumeButton, ReviewAgainButton } from "./review-actions";

export async function generateMetadata(): Promise<Metadata> {
  const dict = await getDictionary();
  return { title: dict.cv.title, robots: { index: false } };
}

export default async function CvReviewPage({ params }: PageProps<"/[locale]/cv/[id]">) {
  const locale = await getLocale();
  const dict = await getDictionary(locale);
  return (
    <div className="mx-auto max-w-5xl px-4 py-8 lg:px-8">
      <Link href={`/${locale}/cv`} className="link text-sm">
        {dict.cv.review.back}
      </Link>
      <Suspense fallback={<div className="skeleton mt-6 h-72" />}>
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
  const errors: Record<string, string> = { ...text.errors };

  return (
    <div className="mt-4 space-y-8">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex min-w-0 items-start gap-4">
          <IconTile icon="📄" size="lg" className="animate-pop" />
          <div className="min-w-0 space-y-1.5">
            <h1 className="page-title">{resume.title || text.defaultTitle}</h1>
            <div className="flex flex-wrap gap-1.5">
              {resume.role_category && (
                <span className="chip bg-brand-100 text-brand-800">
                  {t(text.review.inferred, {
                    category: dict.category[resume.role_category],
                    seniority: dict.seniority[resume.seniority ?? "unknown"],
                  })}
                </span>
              )}
              {review && (
                <span className="chip bg-slate-100 text-slate-600">
                  {t(text.review.reviewedAt, { date: formatDate(review.created_at, locale) ?? "" })}
                </span>
              )}
            </div>
          </div>
        </div>
        <div className="flex flex-wrap items-start gap-2">
          <Link href={`/${locale}/cv/${resume.id}/edit`} className="btn btn-primary btn-sm">
            ✏️ {text.editor.edit}
          </Link>
          <a href={`/${locale}/cv/${resume.id}/export?format=pdf`} className="btn btn-secondary btn-sm">
            PDF
          </a>
          <a href={`/${locale}/cv/${resume.id}/export?format=docx`} className="btn btn-secondary btn-sm">
            DOCX
          </a>
          {review && (
            <ReviewAgainButton
              resumeId={resume.id}
              locale={locale}
              label={text.review.again}
              errors={errors}
              ai={dict.ai}
              categories={text.review.categories}
            />
          )}
          <DeleteResumeButton resumeId={resume.id} locale={locale} label={text.review.delete} confirmText={text.review.deleteConfirm} />
        </div>
      </header>

      {review ? (
        <ReviewBody review={review} resume={resume} dict={dict} />
      ) : (
        <div className="ai-card flex flex-col items-center gap-4 p-8 text-center">
          <span aria-hidden className="animate-float text-5xl">
            🔎
          </span>
          <p className="max-w-md font-bold text-slate-600">
            {resume.source === "builder" && !resume.raw_text ? text.editor.emptyReviewHint : text.review.missing}
          </p>
          <ReviewAgainButton
            resumeId={resume.id}
            locale={locale}
            label={text.upload.submit}
            errors={errors}
            ai={dict.ai}
            categories={text.review.categories}
            primary
          />
        </div>
      )}

      <div className="grid gap-6 md:grid-cols-2">
        <section className="space-y-3">
          <h2 className="flex items-center gap-2 text-xl font-black text-slate-800">
            <span aria-hidden>🎯</span>
            {dict.tailor.list}
          </h2>
          {versions?.length ? (
            <ul className="card divide-y-2 divide-slate-100">
              {versions.map((version) => (
                <li key={version.id} className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
                  <Link href={`/${locale}/cv/${resume.id}/tailored/${version.id}`} className="link">
                    {version.job_title ?? dict.tailor.title}
                  </Link>
                  <span className="shrink-0 text-xs font-semibold text-slate-400">{formatDate(version.created_at, locale)}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="card border-dashed p-4 text-sm font-semibold text-slate-400">{dict.tailor.listEmpty}</p>
          )}
        </section>

        <section className="space-y-3">
          <h2 className="flex items-center gap-2 text-xl font-black text-slate-800">
            <span aria-hidden>✉️</span>
            {dict.letters.list}
          </h2>
          {letters?.length ? (
            <ul className="card divide-y-2 divide-slate-100">
              {letters.map((letter) => (
                <li key={letter.id} className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
                  <Link href={`/${locale}/letters/${letter.id}`} className="link">
                    {[letter.job_title, letter.company_name].filter(Boolean).join(" · ") || dict.letters.title}
                  </Link>
                  <span className="shrink-0 text-xs font-semibold text-slate-400">{formatDate(letter.created_at, locale)}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="card border-dashed p-4 text-sm font-semibold text-slate-400">{dict.letters.listEmpty}</p>
          )}
        </section>
      </div>
    </div>
  );
}

type ResumeWithText = { raw_text: string | null; data: unknown; role_category: string | null };

const PRIORITY_STYLES = {
  high: { chip: "bg-rose-100 text-rose-700", icon: "🔥" },
  medium: { chip: "bg-amber-100 text-amber-800", icon: "⚡" },
  low: { chip: "bg-slate-100 text-slate-600", icon: "💡" },
} as const;

async function ReviewBody({ review, resume, dict }: { review: Review; resume: ResumeWithText; dict: Dictionary }) {
  const text = dict.cv.review;
  const styles = levelStyles(review.overall);
  const level = scoreLevel(review.overall);
  const market = await marketTechnologies(resume.role_category as Parameters<typeof marketTechnologies>[0]);
  const parsed = ResumeData.safeParse(resume.data);
  const known = new Set((parsed.success ? resumeSkills(parsed.data) : []).map((skill) => skill.toLowerCase()));
  const hasSkill = (skill: string) => known.has(skill.toLowerCase()) || mentionsTechnology(resume.raw_text ?? "", skill);

  return (
    <>
      <section className="ai-card grid gap-6 p-6 md:grid-cols-[260px_1fr]">
        <div className={`relative flex flex-col items-center justify-center gap-2 rounded-3xl p-6 text-center ring-2 ${styles.bg}`}>
          <AiBadge className="absolute left-3 top-3" />
          <span aria-hidden className="animate-pop text-4xl">
            {styles.emoji}
          </span>
          <p className="text-xs font-extrabold uppercase tracking-wide text-slate-500">{text.score}</p>
          <p className={`text-6xl font-black tabular-nums ${styles.text}`}>
            <CountUp value={review.overall} decimals={1} />
          </p>
          <Stars value={review.overall} size="md" />
          <p className="text-sm font-bold text-slate-500">{text.outOf}</p>
          <p className={`mt-1 text-base font-black ${styles.text}`}>{text.levels[level]}</p>
          <p className="text-sm font-semibold text-slate-600">{text.cheer[level]}</p>
        </div>
        <div className="space-y-5">
          <h2 className="text-xl font-black text-slate-800">{text.categoriesTitle}</h2>
          {review.categories.map((category, i) => (
            <div key={category.key} className="animate-rise space-y-1.5" style={{ animationDelay: `${i * 80}ms` }}>
              <div className="flex items-center justify-between gap-3">
                <span className="font-extrabold text-slate-700">{text.categories[category.key]}</span>
                <span className="flex items-center gap-2">
                  <Stars value={category.score} size="sm" />
                  <span className="text-sm font-black tabular-nums text-slate-500">{category.score}/5</span>
                </span>
              </div>
              <ScoreBar score={category.score} />
              <p className="text-sm text-slate-600">{category.summary}</p>
            </div>
          ))}
        </div>
      </section>

      {review.strengths.length > 0 && (
        <section className="card space-y-3 border-emerald-200 bg-emerald-50/40 p-5">
          <h2 className="flex items-center gap-2 text-lg font-black text-emerald-800">
            <span aria-hidden>💪</span>
            {text.strengths}
          </h2>
          <ul className="grid gap-2 sm:grid-cols-2">
            {review.strengths.map((strength) => (
              <li key={strength} className="flex gap-2 rounded-2xl bg-white px-3 py-2 text-sm font-semibold text-slate-700">
                <span className="text-emerald-500" aria-hidden>
                  ✔
                </span>
                <span>{strength}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-xl font-black text-slate-800">
            <span aria-hidden>🚀</span>
            {text.suggestions}
          </h2>
          <AiBadge />
        </div>
        <p className="text-sm font-semibold text-slate-500">{text.placeholderNote}</p>
        <ol className="space-y-3">
          {review.suggestions.map((suggestion, index) => {
            const priority = PRIORITY_STYLES[suggestion.priority];
            return (
              <li key={index} className="ai-card space-y-3 p-5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className={`chip ${priority.chip}`}>
                    {priority.icon} {text.priority[suggestion.priority]}
                  </span>
                  <span className="chip bg-violet-50 text-violet-700">{text.categories[suggestion.category]}</span>
                </div>
                <p className="font-bold text-slate-700">{suggestion.issue}</p>
                {(suggestion.before || suggestion.after) && (
                  <div className="grid items-stretch gap-2 text-sm md:grid-cols-[1fr_auto_1fr]">
                    {suggestion.before && (
                      <div className="rounded-2xl border-2 border-rose-100 bg-rose-50/60 p-3">
                        <p className="mb-1 text-xs font-extrabold uppercase tracking-wide text-rose-600">{text.before}</p>
                        <p className="whitespace-pre-line text-slate-600">{suggestion.before}</p>
                      </div>
                    )}
                    {suggestion.before && suggestion.after && (
                      <span aria-hidden className="hidden self-center text-2xl text-violet-400 md:block">
                        ➜
                      </span>
                    )}
                    {suggestion.after && (
                      <div className="rounded-2xl border-2 border-emerald-100 bg-emerald-50/60 p-3 md:col-start-3">
                        <p className="mb-1 text-xs font-extrabold uppercase tracking-wide text-emerald-600">{text.after}</p>
                        <p className="whitespace-pre-line font-semibold text-slate-800">{suggestion.after}</p>
                      </div>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ol>
      </section>

      <section className="grid gap-6 md:grid-cols-2">
        <div className="card space-y-3 p-5">
          <h2 className="flex items-center gap-2 text-lg font-black text-slate-800">
            <span aria-hidden>🧾</span>
            {text.checksTitle}
          </h2>
          <ul className="space-y-1.5 text-sm">
            {review.checks.map((check) => (
              <CheckItem key={check.key} check={check} dict={dict} />
            ))}
          </ul>
        </div>
        {market.technologies.length > 0 && (
          <div className="card space-y-3 p-5">
            <h2 className="flex items-center gap-2 text-lg font-black text-slate-800">
              <span aria-hidden>📈</span>
              {t(text.marketTitle, { category: market.scope ? dict.category[market.scope] : "IT" })}
            </h2>
            <p className="text-xs font-semibold text-slate-500">{t(text.marketNote, { jobs: market.jobs })}</p>
            <ul className="flex flex-wrap gap-1.5">
              {market.technologies.map(({ technology }) => (
                <li
                  key={technology}
                  className={`chip ${hasSkill(technology) ? "bg-emerald-100 text-emerald-800 ring-1 ring-emerald-200" : "bg-slate-100 text-slate-500"}`}
                >
                  {technology}
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>

      <p className="flex items-center gap-2 text-xs font-semibold text-slate-400">
        <span aria-hidden>✨</span>
        {text.aiNote}
      </p>
    </>
  );
}
