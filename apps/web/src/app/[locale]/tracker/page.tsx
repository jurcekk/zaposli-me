import type { Metadata } from "next";
import { Suspense } from "react";
import { ClipboardList } from "lucide-react";
import { getDictionary, getLocale, type Dictionary } from "@/i18n";
import type { Locale } from "@/i18n/config";
import { getDb } from "@/lib/db";
import type { ApplicationRow } from "@/lib/db/types";
import { TrackerBoard, type BoardItem } from "./board";
import { PageHeader } from "@/components/ui";

export async function generateMetadata(): Promise<Metadata> {
  const dict = await getDictionary();
  return { title: dict.tracker.title, robots: { index: false } };
}

export default async function TrackerPage() {
  const locale = await getLocale();
  const dict = await getDictionary(locale);
  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-10 sm:px-6">
      <PageHeader icon={ClipboardList} color="amber" title={dict.tracker.title} subtitle={dict.tracker.subtitle} />
      <Suspense fallback={<div className="skeleton h-64" />}>
        <Board locale={locale} dict={dict} />
      </Suspense>
    </div>
  );
}

async function Board({ locale, dict }: { locale: Locale; dict: Dictionary }) {
  const rows = (await getDb()).all<
    Pick<ApplicationRow, "id" | "title" | "company_name" | "url" | "status" | "notes" | "applied_at" | "remind_at" | "cover_letter_id" | "resume_version_id"> & {
      job_slug: string | null;
      version_resume_id: string | null;
    }
  >(
    `select a.id, a.title, a.company_name, a.url, a.status, a.notes, a.applied_at, a.remind_at, a.cover_letter_id,
            a.resume_version_id, j.slug as job_slug, v.resume_id as version_resume_id
     from applications a
     left join jobs j on j.id = a.job_id and j.is_active = 1 and j.is_hidden = 0
     left join resume_versions v on v.id = a.resume_version_id
     order by a.updated_at desc limit 300`,
  );
  const items: BoardItem[] = rows.map((row) => ({
    id: row.id,
    title: row.title,
    company: row.company_name,
    url: row.url,
    status: row.status,
    notes: row.notes,
    appliedAt: row.applied_at,
    remindAt: row.remind_at,
    jobSlug: row.job_slug,
    tailoredHref: row.version_resume_id ? `/${locale}/cv/${row.version_resume_id}/tailored/${row.resume_version_id}` : null,
    letterHref: row.cover_letter_id ? `/${locale}/letters/${row.cover_letter_id}` : null,
  }));
  return <TrackerBoard items={items} locale={locale} labels={dict.tracker} />;
}
