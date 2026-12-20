import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ArrowLeft, Scissors } from "lucide-react";
import { IconTile } from "@/components/ui";
import { getDictionary, getLocale, t, type Dictionary } from "@/i18n";
import type { Locale } from "@/i18n/config";
import { getDb } from "@/lib/db";
import { VISIBLE_JOB } from "@/lib/jobs";
import { isTemplate } from "@/lib/resume/document";
import { readVersion } from "@/lib/tailor/service";
import { TailoredEditor } from "./tailored-editor";

export async function generateMetadata(): Promise<Metadata> {
  const dict = await getDictionary();
  return { title: dict.tailor.title, robots: { index: false } };
}

export default async function TailoredCvPage({ params }: PageProps<"/[locale]/cv/[id]/tailored/[versionId]">) {
  const locale = await getLocale();
  const dict = await getDictionary(locale);
  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <Suspense fallback={<p className="text-sm text-fg-subtle">{dict.common.loading}</p>}>
        <Tailored params={params} locale={locale} dict={dict} />
      </Suspense>
    </div>
  );
}

async function Tailored({
  params,
  locale,
  dict,
}: {
  params: Promise<{ id: string; versionId: string }>;
  locale: Locale;
  dict: Dictionary;
}) {
  const { id, versionId } = await params;
  const version = await readVersion(versionId);
  if (!version || version.resumeId !== id) notFound();

  const job = version.jobId
    ? (await getDb()).get<{ slug: string; title: string; company_name: string }>(
        `select slug, title, company_name from jobs where id = ? and ${VISIBLE_JOB}`,
        version.jobId,
      )
    : undefined;
  const cvDocument = (await getDictionary(version.language)).cvDocument;
  const editor = dict.cv.editor;

  return (
    <div className="space-y-4">
      <div className="space-y-3">
        <Link href={`/${locale}/cv/${id}`} className="inline-flex items-center gap-1.5 text-sm text-fg-muted transition-colors hover:text-fg">
          <ArrowLeft aria-hidden className="size-4" />
          {editor.back}
        </Link>
        <div className="flex items-center gap-3">
          <IconTile icon={Scissors} color="violet" />
          <h1 className="page-title">{dict.tailor.title}</h1>
        </div>
        <p className="text-sm text-fg-muted">
          {t(dict.tailor.for, { job: job ? `${job.title} · ${job.company_name}` : (version.jobTitle ?? "") })}
          {job && (
            <>
              {" · "}
              <Link href={`/${locale}/jobs/${job.slug}`} className="link">
                {dict.tailor.viewJob}
              </Link>
            </>
          )}
        </p>
      </div>
      <TailoredEditor
        resumeId={id}
        versionId={version.id}
        locale={locale}
        original={version.original}
        changes={version.changes}
        initialTemplate={isTemplate(version.template) ? version.template : "classic"}
        experienceNames={version.original.experience.map((job) => [job.title, job.company].filter(Boolean).join(", "))}
        labels={{
          ...dict.tailor,
          save: editor.save,
          saving: editor.saving,
          saved: editor.saved,
          unsaved: editor.unsaved,
          saveFirst: editor.saveFirst,
          failed: dict.tailor.errors.failed,
          template: editor.template,
          templates: editor.templates,
          preview: editor.preview,
          downloadPdf: editor.downloadPdf,
          downloadDocx: editor.downloadDocx,
        }}
        documentLabels={cvDocument}
      />
    </div>
  );
}
