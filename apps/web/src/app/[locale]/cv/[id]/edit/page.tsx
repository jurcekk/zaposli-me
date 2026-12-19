import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ArrowLeft } from "lucide-react";
import { getDictionary, getLocale, type Dictionary } from "@/i18n";
import type { Locale } from "@/i18n/config";
import { getCurrentUser } from "@/lib/auth";
import { emptyResume, isTemplate } from "@/lib/resume/document";
import { ResumeData } from "@/lib/resume/schema";
import { createClient } from "@/lib/supabase/server";
import { ResumeEditor } from "./editor";

export async function generateMetadata(): Promise<Metadata> {
  const dict = await getDictionary();
  return { title: dict.cv.editor.title, robots: { index: false } };
}

export default async function EditCvPage({ params }: PageProps<"/[locale]/cv/[id]/edit">) {
  const locale = await getLocale();
  const dict = await getDictionary(locale);
  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <Suspense fallback={<p className="text-sm text-fg-subtle">{dict.common.loading}</p>}>
        <Editor params={params} locale={locale} dict={dict} />
      </Suspense>
    </div>
  );
}

async function Editor({ params, locale, dict }: { params: Promise<{ id: string }>; locale: Locale; dict: Dictionary }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id) || !(await getCurrentUser())) notFound();
  const supabase = await createClient();
  const { data: resume } = await supabase.from("resumes").select("id, title, template, language, data").eq("id", id).maybeSingle();
  if (!resume) notFound(); // RLS: only the owner's CV loads

  const parsed = ResumeData.safeParse(resume.data);
  const [sr, en] = await Promise.all([getDictionary("sr"), getDictionary("en")]);
  const text = dict.cv.editor;

  return (
    <div className="space-y-3">
      <Link href={`/${locale}/cv/${resume.id}`} className="inline-flex items-center gap-1.5 text-sm text-fg-muted transition-colors hover:text-fg">
        <ArrowLeft aria-hidden className="size-4" />
        {text.back}
      </Link>
      <h1 className="page-title">{text.title}</h1>
      <ResumeEditor
        resumeId={resume.id}
        locale={locale}
        initial={{
          title: resume.title,
          template: isTemplate(resume.template) ? resume.template : "classic",
          language: resume.language === "en" ? "en" : "sr",
          data: parsed.success ? parsed.data : emptyResume(),
        }}
        labels={{ ...text, failed: dict.cv.errors.failed }}
        documentLabels={{ sr: sr.cvDocument, en: en.cvDocument }}
      />
    </div>
  );
}
