import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ArrowLeft, Mail } from "lucide-react";
import { IconTile } from "@/components/ui";
import { getDictionary, getLocale, t, type Dictionary } from "@/i18n";
import type { Locale } from "@/i18n/config";
import { getCurrentUser } from "@/lib/auth";
import { splitParagraphs } from "@/lib/letters/text";
import { createClient } from "@/lib/supabase/server";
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
  if (!/^[0-9a-f-]{36}$/.test(id) || !(await getCurrentUser())) notFound();
  const supabase = await createClient();
  const { data: letter } = await supabase
    .from("cover_letters")
    .select("id, resume_id, job_id, job_title, company_name, language, tone, length, content, jobs(slug)")
    .eq("id", id)
    .maybeSingle(); // RLS: only the owner's letter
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
          {letter.jobs?.slug && (
            <>
              {" · "}
              <Link href={`/${locale}/jobs/${letter.jobs.slug}`} className="link">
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
