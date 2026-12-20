import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ArrowLeft, Mail } from "lucide-react";
import { IconTile } from "@/components/ui";
import { getDictionary, getLocale, t, type Dictionary } from "@/i18n";
import type { Locale } from "@/i18n/config";
import { getDb } from "@/lib/db";
import type { CoverLetterRow } from "@/lib/db/types";
import { VISIBLE_JOB } from "@/lib/jobs";
import { splitParagraphs } from "@/lib/letters/text";
import { LetterEditor } from "./letter-editor";

export async function generateMetadata(): Promise<Metadata> {
  const dict = await getDictionary();
  return { title: dict.letters.title, robots: { index: false } };
}

export default async function LetterPage({ params }: PageProps<"/[locale]/letters/[id]">) {
  const locale = await getLocale();
  const dict = await getDictionary(locale);
  return (
    <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
      <Suspense fallback={<div className="skeleton h-72" />}>
        <Letter params={params} locale={locale} dict={dict} />
      </Suspense>
    </div>
  );
}

async function Letter({ params, locale, dict }: { params: Promise<{ id: string }>; locale: Locale; dict: Dictionary }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const letter = (await getDb()).get<
    Pick<CoverLetterRow, "id" | "resume_id" | "job_id" | "job_title" | "company_name" | "language" | "tone" | "length" | "content"> & {
      job_slug: string | null;
    }
  >(
    `select l.id, l.resume_id, l.job_id, l.job_title, l.company_name, l.language, l.tone, l.length, l.content,
            (select slug from jobs where id = l.job_id and ${VISIBLE_JOB}) as job_slug
     from cover_letters l where l.id = ?`,
    id,
  );
  if (!letter) notFound();
  const text = dict.letters;
  const editor = dict.cv.editor;
  const details = [text.tones[letter.tone as keyof typeof text.tones], text.lengths[letter.length as keyof typeof text.lengths], text.languages[letter.language === "en" ? "en" : "sr"]]
    .filter(Boolean)
    .join(" · ");

  return (
    <div className="space-y-4">
      <div className="space-y-3">
        {letter.resume_id && (
          <Link href={`/${locale}/cv/${letter.resume_id}`} className="inline-flex items-center gap-1.5 text-sm text-fg-muted transition-colors hover:text-fg">
            <ArrowLeft aria-hidden className="size-4" />
            {dict.nav.cv}
          </Link>
        )}
        <div className="flex items-center gap-3">
          <IconTile icon={Mail} color="violet" />
          <h1 className="page-title">{text.title}</h1>
        </div>
        <p className="text-sm text-fg-muted">
          {t(text.for, { job: [letter.job_title, letter.company_name].filter(Boolean).join(" · ") })}
          {letter.job_slug && (
            <>
              {" · "}
              <Link href={`/${locale}/jobs/${letter.job_slug}`} className="link">
                {dict.tailor.viewJob}
              </Link>
            </>
          )}
        </p>
        <p className="chip tone-ai">{details}</p>
      </div>
      <LetterEditor
        letterId={letter.id}
        exportHref={`/${locale}/letters/${letter.id}/export`}
        initial={splitParagraphs(letter.content)}
        labels={{ ...text, save: editor.save, saving: editor.saving, saved: editor.saved, unsaved: editor.unsaved, saveFirst: editor.saveFirst }}
        ai={dict.ai}
      />
    </div>
  );
}
