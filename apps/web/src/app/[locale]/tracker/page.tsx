import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { getDictionary, getLocale, type Dictionary } from "@/i18n";
import type { Locale } from "@/i18n/config";
import { getCurrentUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { TrackerBoard, type BoardItem } from "./board";

export async function generateMetadata(): Promise<Metadata> {
  const dict = await getDictionary();
  return { title: dict.tracker.title, robots: { index: false } };
}

export default async function TrackerPage() {
  const locale = await getLocale();
  const dict = await getDictionary(locale);
  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-8">
      <header className="space-y-1">
        <h1 className="text-2xl font-bold">{dict.tracker.title}</h1>
        <p className="text-slate-600">{dict.tracker.subtitle}</p>
      </header>
      <Suspense fallback={<p className="text-sm text-slate-500">{dict.common.loading}</p>}>
        <Board locale={locale} dict={dict} />
      </Suspense>
    </div>
  );
}

async function Board({ locale, dict }: { locale: Locale; dict: Dictionary }) {
  if (!(await getCurrentUser())) notFound();
  const supabase = await createClient();
  const { data: rows } = await supabase
    .from("applications")
    .select("id, title, company_name, url, status, notes, applied_at, remind_at, cover_letter_id, jobs(slug), resume_versions(id, resume_id)")
    .order("updated_at", { ascending: false })
    .limit(300); // RLS: own rows
  const items: BoardItem[] = (rows ?? []).map((row) => ({
    id: row.id,
    title: row.title,
    company: row.company_name,
    url: row.url,
    status: row.status,
    notes: row.notes,
    appliedAt: row.applied_at,
    remindAt: row.remind_at,
    jobSlug: row.jobs?.slug ?? null,
    tailoredHref: row.resume_versions ? `/${locale}/cv/${row.resume_versions.resume_id}/tailored/${row.resume_versions.id}` : null,
    letterHref: row.cover_letter_id ? `/${locale}/letters/${row.cover_letter_id}` : null,
  }));
  return <TrackerBoard items={items} locale={locale} labels={dict.tracker} />;
}
