import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { getDictionary, getLocale, type Dictionary } from "@/i18n";
import type { Locale } from "@/i18n/config";
import { getCurrentUser } from "@/lib/auth";
import { formatDate } from "@/lib/format";
import { CATEGORIES, SENIORITIES, type JobCategory, type Seniority } from "@/lib/jobs";
import { createClient } from "@/lib/supabase/server";
import { LearnForm } from "./learn-form";

// The plan is written by the larger model in a Server Action on this page
export const maxDuration = 120;

export async function generateMetadata(): Promise<Metadata> {
  const dict = await getDictionary();
  return { title: dict.learn.title, robots: { index: false } };
}

export default async function LearnPage() {
  const locale = await getLocale();
  const dict = await getDictionary(locale);
  return (
    <div className="mx-auto max-w-3xl space-y-6 px-4 py-8">
      <header className="space-y-1">
        <h1 className="text-2xl font-bold">{dict.learn.title}</h1>
        <p className="text-slate-600">{dict.learn.subtitle}</p>
      </header>
      <Suspense fallback={<p className="text-sm text-slate-500">{dict.common.loading}</p>}>
        <Learn locale={locale} dict={dict} />
      </Suspense>
    </div>
  );
}

/** Next level up is the usual goal; unknown levels start from junior. */
function nextLevel(seniority: string | null): (typeof SENIORITIES)[number] {
  const index = (SENIORITIES as readonly string[]).indexOf(seniority ?? "");
  if (index < 0) return "junior";
  return SENIORITIES[Math.min(index + 1, SENIORITIES.length - 1)];
}

async function Learn({ locale, dict }: { locale: Locale; dict: Dictionary }) {
  const user = await getCurrentUser();
  if (!user) notFound();
  const supabase = await createClient();
  const [{ data: resumes }, { data: plans }] = await Promise.all([
    supabase.from("resumes").select("id, title, role_category, seniority").order("is_primary", { ascending: false }).order("created_at", { ascending: false }),
    supabase.from("learning_plans").select("id, target_role, created_at").order("created_at", { ascending: false }).limit(20),
  ]);
  const text = dict.learn;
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
  const primary = resumes[0];
  const roleLabel = (targetRole: string) => {
    const [category, seniority] = targetRole.split("/");
    return `${dict.category[category as JobCategory] ?? category} · ${dict.seniority[seniority as Seniority] ?? seniority}`;
  };
  return (
    <div className="space-y-8">
      <LearnForm
        locale={locale}
        resumes={resumes.map((resume) => ({ id: resume.id, title: resume.title || dict.cv.defaultTitle }))}
        categories={CATEGORIES.map((value) => ({ value, label: dict.category[value] }))}
        seniorities={SENIORITIES.map((value) => ({ value, label: dict.seniority[value] }))}
        defaults={{ category: primary.role_category ?? "backend", seniority: nextLevel(primary.seniority) }}
        labels={text}
      />
      {plans && plans.length > 0 && (
        <section className="space-y-2">
          <h2 className="text-lg font-semibold">{text.history}</h2>
          <ul className="divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white">
            {plans.map((plan) => (
              <li key={plan.id} className="flex items-center gap-3 px-4 py-3 text-sm">
                <Link href={`/${locale}/learn/${plan.id}`} className="min-w-0 flex-1 truncate font-medium text-indigo-700 hover:underline">
                  {roleLabel(plan.target_role)}
                </Link>
                <span className="shrink-0 text-xs text-slate-500">{formatDate(plan.created_at, locale)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
