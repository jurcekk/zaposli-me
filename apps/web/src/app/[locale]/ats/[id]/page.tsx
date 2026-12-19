import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { CheckItem } from "@/components/check-item";
import { getDictionary, getLocale, type Dictionary } from "@/i18n";
import type { Locale } from "@/i18n/config";
import type { AtsResult } from "@/lib/ats/service";
import type { AtsKeyword } from "@/lib/ats/keywords";
import { getCurrentUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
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
    <div className="mx-auto max-w-3xl px-4 py-8">
      <Suspense fallback={<p className="text-sm text-slate-500">{dict.common.loading}</p>}>
        <Result params={params} locale={locale} dict={dict} />
      </Suspense>
    </div>
  );
}

const FOUND = {
  yes: { icon: "✓", className: "text-emerald-600" },
  partly: { icon: "≈", className: "text-amber-600" },
  no: { icon: "✕", className: "text-red-600" },
} as const;

function KeywordList({ title, keywords, dict }: { title: string; keywords: AtsKeyword[]; dict: Dictionary }) {
  if (!keywords.length) return null;
  return (
    <div className="space-y-2">
      <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">{title}</h3>
      <ul className="space-y-1.5 text-sm">
        {keywords.map((keyword) => (
          <li key={keyword.keyword} className="flex gap-2">
            <span className={`w-4 shrink-0 text-center font-extrabold ${FOUND[keyword.found].className}`} aria-hidden>
              {FOUND[keyword.found].icon}
            </span>
            <span>
              <span className="font-semibold">{keyword.keyword}</span>
              <span className="text-slate-500"> · {dict.ats.found[keyword.found]}</span>
              {keyword.where && <span className="block text-xs text-slate-500">„{keyword.where}“</span>}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

async function Result({ params, locale, dict }: { params: Promise<{ id: string }>; locale: Locale; dict: Dictionary }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id) || !(await getCurrentUser())) notFound();
  const supabase = await createClient();
  const { data: check } = await supabase
    .from("ats_checks")
    .select("id, resume_id, source_url, job_title, company_name, score, result, resumes(title)")
    .eq("id", id)
    .maybeSingle(); // RLS: only the owner's check
  if (!check) notFound();
  const result = check.result as unknown as AtsResult;
  const text = dict.ats;
  const level = check.score >= 75 ? "high" : check.score >= 50 ? "medium" : "low";

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <Link href={`/${locale}/ats`} className="link text-sm">
          ← {text.title}
        </Link>
        <h1 className="page-title">{[check.job_title, check.company_name].filter(Boolean).join(" · ") || text.untitled}</h1>
        <p className="text-sm text-slate-600">
          {text.cv}: {check.resumes?.title || dict.cv.defaultTitle}
          {check.source_url && (
            <>
              {" · "}
              <a href={check.source_url} target="_blank" rel="noopener noreferrer nofollow" className="link">
                {text.source} ↗
              </a>
            </>
          )}
        </p>
      </div>

      <section className="ai-card flex flex-wrap items-center gap-5 p-6">
        <ScoreRing score={check.score} size={104} stroke={10} />
        <div className="min-w-0 flex-1 space-y-1 text-sm">
          <AiBadge />
          <p className="text-lg font-black text-slate-800">{text.levels[level]}</p>
          <p className="font-semibold text-slate-500">{text.scoreHint}</p>
        </div>
      </section>

      <section className="card space-y-4 p-6">
        <h2 className="flex items-center gap-2 text-lg font-black text-slate-800">
          <span aria-hidden>🔑</span>
          {text.keywords}
        </h2>
        <div className="grid gap-6 sm:grid-cols-2">
          <KeywordList title={text.must} keywords={result.keywords.filter((k) => k.importance === "must")} dict={dict} />
          <KeywordList title={text.nice} keywords={result.keywords.filter((k) => k.importance === "nice")} dict={dict} />
        </div>
        <p className="text-xs font-semibold text-slate-500">{text.partlyHint}</p>
      </section>

      {result.tips.length > 0 && (
        <section className="ai-card space-y-3 p-6">
          <h2 className="flex items-center gap-2 text-lg font-black text-slate-800">
            <span aria-hidden>🚀</span>
            {text.tips}
          </h2>
          <ul className="space-y-2 text-sm text-slate-700">
            {result.tips.map((tip) => (
              <li key={tip} className="flex gap-2 rounded-2xl bg-violet-50/60 px-3 py-2 font-semibold">
                <span aria-hidden>💡</span>
                <span>{tip}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="card space-y-3 p-6">
        <h2 className="flex items-center gap-2 text-lg font-black text-slate-800">
          <span aria-hidden>🧾</span>
          {text.format}
        </h2>
        <ul className="space-y-1.5 text-sm">
          {result.format.map((item) => (
            <CheckItem key={item.key} check={item} dict={dict} />
          ))}
        </ul>
      </section>

      {check.resume_id && (
        <div className="flex flex-wrap gap-2 text-sm">
          <Link href={`/${locale}/cv/${check.resume_id}/edit`} className="btn btn-primary btn-sm">
            ✏️ {dict.cv.editor.edit}
          </Link>
        </div>
      )}
    </div>
  );
}
