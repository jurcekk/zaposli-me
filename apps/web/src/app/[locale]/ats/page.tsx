import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { FileText, History, Mail, ScanSearch } from "lucide-react";
import { ScoreRing } from "@/components/fx";
import { EmptyState, IconTile, PageHeader } from "@/components/ui";
import { getDictionary, getLocale, type Dictionary } from "@/i18n";
import type { Locale } from "@/i18n/config";
import { getDb } from "@/lib/db";
import { formatDate } from "@/lib/format";
import { resumeOptions } from "@/lib/resume/options";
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
  const resumes = await resumeOptions(locale, dict);
  // Checks and the letters written for postings from elsewhere (letters for our jobs are on the job's page); score null: a letter
  const history = db.all<{ id: string; job_title: string | null; company_name: string | null; score: number | null; created_at: string }>(
    `select id, job_title, company_name, score, created_at from ats_checks
     union all
     select id, job_title, company_name, null, created_at from cover_letters where job_text is not null
     order by created_at desc limit 20`,
  );
  const text = dict.ats;
  if (!resumes.length) {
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
      <AtsForm locale={locale} resumes={resumes} labels={{ ...text, errors: { ...dict.letters.errors, ...text.errors } }} letter={dict.letters} ai={dict.ai} />
      {history.length > 0 && (
        <section className="space-y-3">
          <h2 className="section-title flex items-center gap-2">
            <History aria-hidden className="size-4 text-fg-subtle" />
            {text.history}
          </h2>
          <ul className="card divide-y divide-line">
            {history.map((item) => (
              <li key={item.id}>
                <Link
                  href={`/${locale}/${item.score === null ? "letters" : "ats"}/${item.id}`}
                  className="group flex items-center gap-3 px-4 py-3 text-sm transition-colors first:rounded-t-xl last:rounded-b-xl hover:bg-raised"
                >
                  {item.score === null ? <IconTile icon={Mail} color="violet" /> : <ScoreRing score={item.score} size={40} stroke={4} animate={false} />}
                  <span className="min-w-0 flex-1 truncate font-medium text-fg group-hover:text-brand-300">
                    {[item.job_title, item.company_name].filter(Boolean).join(" · ") || text.untitled}
                  </span>
                  <span className="hidden shrink-0 text-xs text-fg-subtle sm:block">{item.score === null ? text.mode.letter : text.mode.check}</span>
                  <span className="shrink-0 font-mono text-xs text-fg-subtle">{formatDate(item.created_at, locale)}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
