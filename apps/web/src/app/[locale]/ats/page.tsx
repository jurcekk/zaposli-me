import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { FileText, History, ScanSearch } from "lucide-react";
import { ScoreRing } from "@/components/fx";
import { EmptyState, PageHeader } from "@/components/ui";
import { getDictionary, getLocale, type Dictionary } from "@/i18n";
import type { Locale } from "@/i18n/config";
import { getDb } from "@/lib/db";
import { formatDate } from "@/lib/format";
import { AtsForm } from "./ats-form";

export async function generateMetadata(): Promise<Metadata> {
  const dict = await getDictionary();
  return { title: dict.ats.title, robots: { index: false } };
}

export default async function AtsPage() {
  const locale = await getLocale();
  const dict = await getDictionary(locale);
  return (
    <div className="mx-auto max-w-3xl space-y-6 px-4 py-10 sm:px-6">
      <PageHeader icon={ScanSearch} color="violet" title={dict.ats.title} subtitle={dict.ats.subtitle} />
      <Suspense fallback={<div className="skeleton h-72" />}>
        <Ats locale={locale} dict={dict} />
      </Suspense>
    </div>
  );
}

async function Ats({ locale, dict }: { locale: Locale; dict: Dictionary }) {
  const db = await getDb();
  const resumes = db.all<{ id: string; title: string | null }>("select id, title from resumes order by is_primary desc, created_at desc");
  const checks = db.all<{ id: string; job_title: string | null; company_name: string | null; score: number; created_at: string }>(
    "select id, job_title, company_name, score, created_at from ats_checks order by created_at desc limit 20",
  );
  const text = dict.ats;
  if (!resumes?.length) {
    return (
      <EmptyState icon={FileText} title={dict.matches.noCv}>
        <Link href={`/${locale}/cv`} className="btn btn-primary">
          <FileText aria-hidden />
          {dict.matches.uploadCv}
        </Link>
      </EmptyState>
    );
  }
  return (
    <div className="space-y-8">
      <AtsForm locale={locale} resumes={resumes.map((resume) => ({ id: resume.id, title: resume.title || dict.cv.defaultTitle }))} labels={text} ai={dict.ai} />
      {checks && checks.length > 0 && (
        <section className="space-y-3">
          <h2 className="section-title flex items-center gap-2">
            <History aria-hidden className="size-4 text-fg-subtle" />
            {text.history}
          </h2>
          <ul className="card divide-y divide-line">
            {checks.map((check) => (
              <li key={check.id}>
                <Link
                  href={`/${locale}/ats/${check.id}`}
                  className="group flex items-center gap-3 px-4 py-3 text-sm transition-colors first:rounded-t-xl last:rounded-b-xl hover:bg-raised"
                >
                  <ScoreRing score={check.score} size={40} stroke={4} animate={false} />
                  <span className="min-w-0 flex-1 truncate font-medium text-fg group-hover:text-brand-300">
                    {[check.job_title, check.company_name].filter(Boolean).join(" · ") || text.untitled}
                  </span>
                  <span className="shrink-0 font-mono text-xs text-fg-subtle">{formatDate(check.created_at, locale)}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
