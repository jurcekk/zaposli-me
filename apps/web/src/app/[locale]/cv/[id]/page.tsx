import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  Check,
  CircleCheck,
  Download,
  FileSearch,
  FileText,
  Flame,
  Lightbulb,
  ListChecks,
  Mail,
  Pencil,
  Sparkles,
  Star,
  Target,
  TrendingUp,
  Zap,
} from "lucide-react";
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
import { SetPrimaryButton } from "../set-primary-button";
import { DeleteResumeButton, ReviewAgainButton } from "./review-actions";

export async function generateMetadata(): Promise<Metadata> {
  const dict = await getDictionary();
  return { title: dict.cv.title, robots: { index: false } };
}

export default async function CvReviewPage({ params }: PageProps<"/[locale]/cv/[id]">) {
  const locale = await getLocale();
  const dict = await getDictionary(locale);
  return (
    <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6">
      <Link href={`/${locale}/cv`} className="inline-flex items-center gap-1.5 text-sm text-fg-muted transition-colors hover:text-fg">
        <ArrowLeft aria-hidden className="size-4" />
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
    <div className="mt-5 space-y-8">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex min-w-0 items-start gap-4">
          <IconTile icon={FileText} />
          <div className="min-w-0 space-y-2">
            <h1 className="page-title">{resume.title || text.defaultTitle}</h1>
            <div className="flex flex-wrap gap-1.5">
              {resume.is_primary && (
                <span className="chip tone-brand" title={text.list.primaryHint}>
                  <Star aria-hidden className="fill-current" />
                  {text.review.primary}
                </span>
              )}
              {resume.role_category && (
                <span className="chip tone-brand">
                  {t(text.review.inferred, {
                    category: dict.category[resume.role_category],
                    seniority: dict.seniority[resume.seniority ?? "unknown"],
                  })}
                </span>
              )}
              {review && <span className="chip">{t(text.review.reviewedAt, { date: formatDate(review.created_at, locale) ?? "" })}</span>}
            </div>
          </div>
        </div>
        <div className="flex flex-wrap items-start gap-2">
          {!resume.is_primary && <SetPrimaryButton resumeId={resume.id} label={text.list.makePrimary} hint={text.list.primaryHint} />}
          <Link href={`/${locale}/cv/${resume.id}/edit`} className="btn btn-secondary btn-sm">
            <Pencil aria-hidden />
            {text.editor.edit}
          </Link>
          <a href={`/${locale}/cv/${resume.id}/export?format=pdf`} className="btn btn-secondary btn-sm">
            <Download aria-hidden />
            PDF
          </a>
          <a href={`/${locale}/cv/${resume.id}/export?format=docx`} className="btn btn-secondary btn-sm">
            <Download aria-hidden />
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
        <div className="ai-card flex flex-col items-center gap-4 px-6 py-10 text-center">
          <IconTile icon={FileSearch} color="violet" size="lg" />
          <p className="max-w-md text-fg-muted">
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
        <DocumentList
          icon={<Target aria-hidden className="size-4 text-fg-subtle" />}
          title={dict.tailor.list}
          empty={dict.tailor.listEmpty}
          items={(versions ?? []).map((version) => ({
            id: version.id,
            href: `/${locale}/cv/${resume.id}/tailored/${version.id}`,
            label: version.job_title ?? dict.tailor.title,
            date: formatDate(version.created_at, locale),
          }))}
        />
        <DocumentList
          icon={<Mail aria-hidden className="size-4 text-fg-subtle" />}
          title={dict.letters.list}
          empty={dict.letters.listEmpty}
          items={(letters ?? []).map((letter) => ({
            id: letter.id,
            href: `/${locale}/letters/${letter.id}`,
            label: [letter.job_title, letter.company_name].filter(Boolean).join(" · ") || dict.letters.title,
            date: formatDate(letter.created_at, locale),
          }))}
        />
      </div>
    </div>
  );
}

/** Documents made from this CV (tailored versions, cover letters). */
function DocumentList({
  icon,
  title,
  empty,
  items,
}: {
  icon: React.ReactNode;
  title: string;
  empty: string;
  items: { id: string; href: string; label: string; date: string | null }[];
}) {
  return (
    <section className="space-y-3">
      <h2 className="section-title flex items-center gap-2">
        {icon}
        {title}
      </h2>
      {items.length ? (
        <ul className="card divide-y divide-line">
          {items.map((item) => (
            <li key={item.id}>
              <Link
                href={item.href}
                className="group flex items-center justify-between gap-3 px-4 py-3 text-sm transition-colors first:rounded-t-xl last:rounded-b-xl hover:bg-raised"
              >
                <span className="min-w-0 truncate font-medium text-fg group-hover:text-brand-300">{item.label}</span>
                <span className="shrink-0 font-mono text-xs text-fg-subtle">{item.date}</span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="rounded-xl border border-dashed border-line-strong p-4 text-sm text-fg-subtle">{empty}</p>
      )}
    </section>
  );
}

type ResumeWithText = { raw_text: string | null; data: unknown; role_category: string | null };

const PRIORITY_STYLES = {
  high: { chip: "tone-danger", icon: Flame },
  medium: { chip: "tone-warning", icon: Zap },
  low: { chip: "", icon: Lightbulb },
} as const;

async function ReviewBody({ review, resume, dict }: { review: Review; resume: ResumeWithText; dict: Dictionary }) {
  const text = dict.cv.review;
  const styles = levelStyles(review.overall);
  const LevelIcon = styles.icon;
  const level = scoreLevel(review.overall);
  const market = await marketTechnologies(resume.role_category as Parameters<typeof marketTechnologies>[0]);
  const parsed = ResumeData.safeParse(resume.data);
  const known = new Set((parsed.success ? resumeSkills(parsed.data) : []).map((skill) => skill.toLowerCase()));
  const hasSkill = (skill: string) => known.has(skill.toLowerCase()) || mentionsTechnology(resume.raw_text ?? "", skill);

  return (
    <>
      <section className="ai-card grid gap-6 p-5 sm:p-6 md:grid-cols-[240px_1fr]">
        <div className="relative flex flex-col items-center justify-center gap-2 rounded-lg bg-canvas/60 p-6 text-center ring-1 ring-inset ring-line">
          <AiBadge className="absolute left-3 top-3" />
          <span aria-hidden className={`mb-1 flex size-10 items-center justify-center rounded-full ${styles.tone}`}>
            <LevelIcon className="size-5" strokeWidth={1.75} />
          </span>
          <p className="eyebrow">{text.score}</p>
          <p className={`text-5xl font-semibold tracking-tight tabular-nums ${styles.text}`}>
            <CountUp value={review.overall} decimals={1} />
          </p>
          <Stars value={review.overall} size="md" />
          <p className="text-xs text-fg-subtle">{text.outOf}</p>
          <p className={`mt-2 font-semibold ${styles.text}`}>{text.levels[level]}</p>
          <p className="text-sm text-fg-muted">{text.cheer[level]}</p>
        </div>
        <div className="space-y-5">
          <h2 className="section-title">{text.categoriesTitle}</h2>
          {review.categories.map((category, i) => (
            <div key={category.key} className="animate-rise space-y-2" style={{ animationDelay: `${i * 50}ms` }}>
              <div className="flex items-center justify-between gap-3">
                <span className="text-sm font-medium text-fg">{text.categories[category.key]}</span>
                <span className="flex items-center gap-2">
                  <Stars value={category.score} size="sm" />
                  <span className="font-mono text-xs tabular-nums text-fg-subtle">{category.score}/5</span>
                </span>
              </div>
              <ScoreBar score={category.score} />
              <p className="text-sm text-fg-muted">{category.summary}</p>
            </div>
          ))}
        </div>
      </section>

      {review.strengths.length > 0 && (
        <section className="card space-y-3 p-5">
          <h2 className="section-title flex items-center gap-2">
            <CircleCheck aria-hidden className="size-4 text-emerald-400" />
            {text.strengths}
          </h2>
          <ul className="grid gap-2 sm:grid-cols-2">
            {review.strengths.map((strength) => (
              <li key={strength} className="flex gap-2 rounded-lg bg-raised px-3 py-2 text-sm text-fg-muted">
                <Check aria-hidden className="mt-0.5 size-4 shrink-0 text-emerald-400" />
                <span>{strength}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="section-title flex items-center gap-2">
            <Sparkles aria-hidden className="size-4 text-violet-300" />
            {text.suggestions}
          </h2>
          <AiBadge />
        </div>
        <p className="text-sm text-fg-subtle">{text.placeholderNote}</p>
        <ol className="space-y-3">
          {review.suggestions.map((suggestion, index) => {
            const priority = PRIORITY_STYLES[suggestion.priority];
            const PriorityIcon = priority.icon;
            return (
              <li key={index} className="card space-y-3 p-5">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className={`chip ${priority.chip}`}>
                    <PriorityIcon aria-hidden />
                    {text.priority[suggestion.priority]}
                  </span>
                  <span className="chip">{text.categories[suggestion.category]}</span>
                </div>
                <p className="font-medium text-fg">{suggestion.issue}</p>
                {(suggestion.before || suggestion.after) && (
                  <div className="grid items-stretch gap-2 text-sm md:grid-cols-[1fr_auto_1fr]">
                    {suggestion.before && (
                      <div className="rounded-lg border border-rose-400/20 bg-rose-500/[0.05] p-3">
                        <p className="eyebrow mb-1 text-rose-300">{text.before}</p>
                        <p className="whitespace-pre-line text-fg-muted">{suggestion.before}</p>
                      </div>
                    )}
                    {suggestion.before && suggestion.after && (
                      <span aria-hidden className="flex items-center justify-center text-fg-subtle">
                        <ArrowRight className="hidden size-4 md:block" />
                        <ArrowDown className="size-4 md:hidden" />
                      </span>
                    )}
                    {suggestion.after && (
                      <div className="rounded-lg border border-emerald-400/20 bg-emerald-500/[0.05] p-3 md:col-start-3">
                        <p className="eyebrow mb-1 text-emerald-300">{text.after}</p>
                        <p className="whitespace-pre-line text-fg">{suggestion.after}</p>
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
          <h2 className="section-title flex items-center gap-2">
            <ListChecks aria-hidden className="size-4 text-fg-subtle" />
            {text.checksTitle}
          </h2>
          <ul className="space-y-2 text-sm text-fg-muted">
            {review.checks.map((check) => (
              <CheckItem key={check.key} check={check} dict={dict} />
            ))}
          </ul>
        </div>
        {market.technologies.length > 0 && (
          <div className="card space-y-3 p-5">
            <h2 className="section-title flex items-center gap-2">
              <TrendingUp aria-hidden className="size-4 text-fg-subtle" />
              {t(text.marketTitle, { category: market.scope ? dict.category[market.scope] : "IT" })}
            </h2>
            <p className="text-xs text-fg-subtle">{t(text.marketNote, { jobs: market.jobs })}</p>
            <ul className="flex flex-wrap gap-1.5">
              {market.technologies.map(({ technology }) => (
                <li key={technology} className={`chip ${hasSkill(technology) ? "tone-success" : ""}`}>
                  {hasSkill(technology) && <Check aria-hidden />}
                  {technology}
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>

      <p className="flex items-center gap-2 text-xs text-fg-subtle">
        <Sparkles aria-hidden className="size-3.5 text-violet-300" />
        {text.aiNote}
      </p>
    </>
  );
}
