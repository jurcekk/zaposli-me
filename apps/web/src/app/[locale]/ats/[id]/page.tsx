import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ArrowLeft, Check, ExternalLink, KeyRound, Lightbulb, ListChecks, Pencil, Sparkles, X, type LucideIcon } from "lucide-react";
import { CheckItem } from "@/components/check-item";
import { getDictionary, getLocale, type Dictionary } from "@/i18n";
import type { Locale } from "@/i18n/config";
import type { AtsResult } from "@/lib/ats/service";
import type { AtsKeyword } from "@/lib/ats/keywords";
import { getDb } from "@/lib/db";
import type { AtsCheckRow } from "@/lib/db/types";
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
    <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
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
              {keyword.where && <span className="block text-xs text-fg-subtle">„{keyword.where}“</span>}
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
    Pick<AtsCheckRow, "id" | "resume_id" | "source_url" | "job_title" | "company_name" | "score" | "result"> & { resume_title: string | null }
  >(
    `select c.id, c.resume_id, c.source_url, c.job_title, c.company_name, c.score, c.result, r.title as resume_title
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
          {text.title}
        </Link>
        <h1 className="page-title">{[check.job_title, check.company_name].filter(Boolean).join(" · ") || text.untitled}</h1>
        <p className="text-sm text-fg-muted">
          {text.cv}: {check.resume_title || dict.cv.defaultTitle}
          {check.source_url && (
            <>
              {" · "}
              <a href={check.source_url} target="_blank" rel="noopener noreferrer nofollow" className="link inline-flex items-center gap-1">
                {text.source}
                <ExternalLink aria-hidden className="size-3.5" />
              </a>
            </>
          )}
        </p>
      </div>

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
        <div className="grid gap-6 sm:grid-cols-2">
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
  );
}
