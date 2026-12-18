import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { MatchBadge } from "@/components/match-score";
import { getDictionary, getLocale, type Dictionary } from "@/i18n";
import type { Locale } from "@/i18n/config";
import { getCurrentUser } from "@/lib/auth";
import { formatDate } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { AtsForm } from "./ats-form";

// Reading a link and the AI check run in a Server Action on this page
export const maxDuration = 90;

export async function generateMetadata(): Promise<Metadata> {
  const dict = await getDictionary();
  return { title: dict.ats.title, robots: { index: false } };
}

export default async function AtsPage() {
  const locale = await getLocale();
  const dict = await getDictionary(locale);
  return (
    <div className="mx-auto max-w-3xl space-y-6 px-4 py-8">
      <header className="space-y-1">
        <h1 className="text-2xl font-bold">{dict.ats.title}</h1>
        <p className="text-slate-600">{dict.ats.subtitle}</p>
      </header>
      <Suspense fallback={<p className="text-sm text-slate-500">{dict.common.loading}</p>}>
        <Ats locale={locale} dict={dict} />
      </Suspense>
    </div>
  );
}

async function Ats({ locale, dict }: { locale: Locale; dict: Dictionary }) {
  const user = await getCurrentUser();
  if (!user) notFound();
  const supabase = await createClient();
  const [{ data: resumes }, { data: checks }] = await Promise.all([
    supabase.from("resumes").select("id, title").order("is_primary", { ascending: false }).order("created_at", { ascending: false }),
    supabase.from("ats_checks").select("id, job_title, company_name, score, created_at").order("created_at", { ascending: false }).limit(20),
  ]);
  const text = dict.ats;
  if (!resumes?.length) {
    return (
      <div className="rounded-lg border border-dashed border-slate-300 p-8 text-center text-sm text-slate-600">
        <p>{dict.matches.noCv}</p>
        <Link href={`/${locale}/cv`} className="mt-3 inline-block rounded-md bg-indigo-600 px-4 py-2 font-medium text-white hover:bg-indigo-500">
          {dict.matches.uploadCv}
        </Link>
      </div>
    );
  }
  return (
    <div className="space-y-8">
      <AtsForm locale={locale} resumes={resumes.map((resume) => ({ id: resume.id, title: resume.title || dict.cv.defaultTitle }))} labels={text} />
      {checks && checks.length > 0 && (
        <section className="space-y-2">
          <h2 className="text-lg font-semibold">{text.history}</h2>
          <ul className="divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white">
            {checks.map((check) => (
              <li key={check.id} className="flex items-center gap-3 px-4 py-3 text-sm">
                <MatchBadge score={check.score} />
                <Link href={`/${locale}/ats/${check.id}`} className="min-w-0 flex-1 truncate font-medium text-indigo-700 hover:underline">
                  {[check.job_title, check.company_name].filter(Boolean).join(" · ") || text.untitled}
                </Link>
                <span className="shrink-0 text-xs text-slate-500">{formatDate(check.created_at, locale)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
