import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ArrowDown, ArrowLeft, ArrowRight, Check, ExternalLink, KeyRound, Lightbulb, ListChecks, Mail, Pencil, Sparkles, X, type LucideIcon } from "lucide-react";
import { CheckItem } from "@/components/check-item";
import { getDictionary, getLocale, type Dictionary } from "@/i18n";
import type { Locale } from "@/i18n/config";
import type { AtsResult } from "@/lib/ats/service";
import type { AtsKeyword } from "@/lib/ats/keywords";
import { getDb } from "@/lib/db";
import type { AtsCheckRow } from "@/lib/db/types";
import { formatDateTime } from "@/lib/format";
import { detectLanguage } from "@/lib/letters/text";
import { LetterForm } from "../../letters/letter-form";
import { ScoreRing } from "@/components/fx";
import { AiBadge } from "@/components/ui";

export async function generateMetadata(): Promise<Metadata> {
  const dict = await getDictionary();
  return { title: dict.ats.title, robots: { index: false } };
}

export default async function AtsResultPage({ params }: PageProps<"/[locale]/ats/[id]">) {
  const locale = await getLocale();
  const dict = await getDictionary(locale);
  return (
    <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6">
      <Suspense fallback={<p className="text-sm text-fg-subtle">{dict.common.loading}</p>}>
        <Result params={params} locale={locale} dict={dict} />
      </Suspense>
    </div>
  );
}

const FOUND: Record<AtsKeyword["found"], { icon: LucideIcon | null; className: string }> = {
  yes: { icon: Check, className: "text-emerald-400" },
  partly: { icon: null, className: "text-amber-400" },
  no: { icon: X, className: "text-rose-400" },
};

/** The AI sometimes puts its quotes from the CV in quotation marks of its own. */
const OUTER_QUOTES = /^[„“”"]+|[„“”"]+$/g;

function KeywordList({ title, keywords, dict }: { title: string; keywords: AtsKeyword[]; dict: Dictionary }) {
  if (!keywords.length) return null;
  return (
    <div className="space-y-2">
      <h3 className="eyebrow">{title}</h3>
      <ul className="space-y-2 text-sm">
        {keywords.map((keyword) => {
          const found = FOUND[keyword.found];
          const Icon = found.icon;
          return (
          <li key={keyword.keyword} className="flex gap-2">
            <span className={`mt-0.5 flex size-4 shrink-0 items-center justify-center font-medium ${found.className}`} aria-hidden>
              {Icon ? <Icon className="size-4" /> : "≈"}
            </span>
            <span>
              <span className="font-medium text-fg">{keyword.keyword}</span>
              <span className="text-fg-subtle"> · {dict.ats.found[keyword.found]}</span>
              {keyword.where && <span className="block text-xs text-fg-subtle">„{keyword.where.replace(OUTER_QUOTES, "")}“</span>}
            </span>
          </li>
          );
        })}
      </ul>
    </div>
  );
}

async function Result({ params, locale, dict }: { params: Promise<{ id: string }>; locale: Locale; dict: Dictionary }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const check = (await getDb()).get<
    Pick<AtsCheckRow, "id" | "resume_id" | "source_url" | "job_title" | "company_name" | "job_text" | "score" | "result"> & { resume_title: string | null }
  >(
    `select c.id, c.resume_id, c.source_url, c.job_title, c.company_name, c.job_text, c.score, c.result, r.title as resume_title
     from ats_checks c left join resumes r on r.id = c.resume_id
     where c.id = ?`,
    id,
  );
  if (!check) notFound();
  const result = check.result as unknown as AtsResult;
  const text = dict.ats;
  const level = check.score >= 75 ? "high" : check.score >= 50 ? "medium" : "low";

  return (
    <div className="space-y-6">
      <div className="space-y-3">
        <Link href={`/${locale}/ats`} className="inline-flex items-center gap-1.5 text-sm text-fg-muted transition-colors hover:text-fg">
          <ArrowLeft aria-hidden className="size-4" />
          {text.back}
        </Link>
        <h1 className="page-title">{[check.job_title, check.company_name].filter(Boolean).join(" · ") || text.untitled}</h1>
        <p className="text-sm text-fg-muted">
          {/* The CV may have been deleted since */}
          {check.resume_id && `${text.cv}: ${check.resume_title || dict.cv.defaultTitle}`}
          {check.source_url && (
            <>
              {check.resume_id && " · "}
              <a href={check.source_url} target="_blank" rel="noopener noreferrer nofollow" className="link inline-flex items-center gap-1">
                {text.source}
                <ExternalLink aria-hidden className="size-3.5" />
              </a>
            </>
          )}
        </p>
        {/* On a phone the letter is below the whole check */}
        <a href="#letter" className="btn btn-secondary btn-sm w-fit lg:hidden">
          <Mail aria-hidden />
          {text.mode.letter}
          <ArrowDown aria-hidden />
        </a>
      </div>

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="space-y-6">
          <section className="ai-card flex flex-wrap items-center gap-5 p-5 sm:p-6">
            <ScoreRing score={check.score} size={96} stroke={7} />
            <div className="min-w-0 flex-1 space-y-1.5 text-sm">
              <AiBadge />
              <p className="text-lg font-semibold text-fg">{text.levels[level]}</p>
              <p className="text-fg-muted">{text.scoreHint}</p>
            </div>
          </section>

          <section className="card space-y-4 p-5 sm:p-6">
            <h2 className="section-title flex items-center gap-2">
              <KeyRound aria-hidden className="size-4 text-fg-subtle" />
              {text.keywords}
            </h2>
            <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
              <KeywordList title={text.must} keywords={result.keywords.filter((k) => k.importance === "must")} dict={dict} />
              <KeywordList title={text.nice} keywords={result.keywords.filter((k) => k.importance === "nice")} dict={dict} />
            </div>
            <p className="text-xs text-fg-subtle">{text.partlyHint}</p>
          </section>

          {result.tips.length > 0 && (
            <section className="ai-card space-y-3 p-5 sm:p-6">
              <h2 className="section-title flex items-center gap-2">
                <Sparkles aria-hidden className="size-4 text-violet-300" />
                {text.tips}
              </h2>
              <ul className="space-y-2 text-sm text-fg-muted">
                {result.tips.map((tip) => (
                  <li key={tip} className="flex gap-2 rounded-lg bg-raised px-3 py-2">
                    <Lightbulb aria-hidden className="mt-0.5 size-4 shrink-0 text-violet-300" />
                    <span>{tip}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section className="card space-y-3 p-5 sm:p-6">
            <h2 className="section-title flex items-center gap-2">
              <ListChecks aria-hidden className="size-4 text-fg-subtle" />
              {text.format}
            </h2>
            <ul className="space-y-2 text-sm text-fg-muted">
              {result.format.map((item) => (
                <CheckItem key={item.key} check={item} dict={dict} />
              ))}
            </ul>
          </section>

          {check.resume_id && (
            <div className="flex flex-wrap gap-2 text-sm">
              <Link href={`/${locale}/cv/${check.resume_id}/edit`} className="btn btn-primary btn-sm">
                <Pencil aria-hidden />
                {dict.cv.editor.edit}
              </Link>
            </div>
          )}
        </div>

        <aside id="letter" className="scroll-mt-20 lg:sticky lg:top-[4.5rem]">
          <PostingLetter check={check} locale={locale} dict={dict} />
        </aside>
      </div>
    </div>
  );
}

/** A cover letter for the posting that was checked, from the same CV (from the primary one if that CV is gone). */
async function PostingLetter({ check, locale, dict }: {
  check: Pick<AtsCheckRow, "id" | "resume_id" | "job_text">;
  locale: Locale;
  dict: Dictionary;
}) {
  const letters = (await getDb()).all<{ id: string; created_at: string }>(
    "select id, created_at from cover_letters where ats_check_id = ? order by created_at desc",
    check.id,
  );
  const text = dict.letters;
  const form = (
    <LetterForm
      posting={{ atsCheckId: check.id }}
      locale={locale}
      language={detectLanguage(check.job_text)}
      labels={{ ...text, errors: { ...dict.ats.errors, ...text.errors } }}
      ai={dict.ai}
    />
  );
  return (
    <section className="ai-card space-y-3 p-5">
      <h2 className="section-title flex items-center gap-2">
        <Mail aria-hidden className="size-4 text-violet-300" />
        {dict.ats.letterTitle}
      </h2>
      {letters.length === 0 ? (
        <>
          <p className="text-sm text-fg-muted">{check.resume_id ? dict.ats.letterHint : dict.ats.letterHintPrimary}</p>
          {form}
        </>
      ) : (
        <>
          <ul className="space-y-2">
            {letters.map((letter) => (
              <li key={letter.id}>
                <Link href={`/${locale}/letters/${letter.id}`} className="btn btn-secondary btn-sm w-full justify-between">
                  {text.open}
                  <span className="flex items-center gap-2 font-mono text-xs font-normal text-fg-subtle">
                    {formatDateTime(letter.created_at, locale)}
                    <ArrowRight aria-hidden />
                  </span>
                </Link>
              </li>
            ))}
          </ul>
          <details className="group text-sm">
            <summary className="cursor-pointer text-fg-muted transition-colors hover:text-fg">{dict.ats.letterAgain}</summary>
            <div className="mt-3">{form}</div>
          </details>
        </>
      )}
    </section>
  );
}
