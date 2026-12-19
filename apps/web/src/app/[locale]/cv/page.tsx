import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Briefcase, FilePlus2, FileText, Inbox, Star } from "lucide-react";
import { AiBadge, EmptyState, IconTile, PageHeader } from "@/components/ui";
import { getDictionary, getLocale, t, type Dictionary } from "@/i18n";
import type { Locale } from "@/i18n/config";
import { getCurrentUser } from "@/lib/auth";
import { formatDate } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { ScoreBadge } from "./score";
import { createBlankResume } from "./actions";
import { SetPrimaryButton } from "./set-primary-button";
import { UploadForm } from "./upload-form";

export async function generateMetadata(): Promise<Metadata> {
  const dict = await getDictionary();
  return { title: dict.cv.title, robots: { index: false } };
}

export default async function CvPage() {
  const locale = await getLocale();
  const dict = await getDictionary(locale);
  return (
    <div className="mx-auto max-w-5xl space-y-8 px-4 py-10 sm:px-6">
      <PageHeader icon={FileText} title={dict.cv.title} subtitle={dict.cv.subtitle} />
      <Suspense fallback={<div className="skeleton h-64" />}>
        <CvContent locale={locale} dict={dict} />
      </Suspense>
    </div>
  );
}

async function CvContent({ locale, dict }: { locale: Locale; dict: Dictionary }) {
  const user = await getCurrentUser();
  if (!user) notFound(); // only when Supabase isn't reachable: the proxy signs every browser in
  const supabase = await createClient();
  const { data: resumes } = await supabase
    .from("resumes")
    .select("id, title, source, file_type, language, is_primary, created_at, resume_reviews(overall, created_at)")
    .order("is_primary", { ascending: false })
    .order("created_at", { ascending: false })
    .order("created_at", { referencedTable: "resume_reviews", ascending: false })
    .limit(1, { referencedTable: "resume_reviews" });
  const text = dict.cv;

  return (
    <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-2">
      <section className="ai-card space-y-4 p-5 sm:p-6">
        <div className="flex items-center justify-between gap-3">
          <h2 className="section-title">{text.upload.title}</h2>
          <AiBadge />
        </div>
        <p className="text-sm text-fg-muted">{text.upload.hint}</p>
        <UploadForm
          userId={user.id}
          locale={locale}
          labels={{
            choose: text.upload.choose,
            hint: text.upload.dropHint,
            submit: text.upload.submit,
            privacy: text.upload.privacy,
            errors: text.errors,
          }}
          ai={dict.ai}
          categories={text.review.categories}
        />
        <form action={createBlankResume} className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4 text-sm">
          <input type="hidden" name="locale" value={locale} />
          <span className="text-fg-subtle">{text.editor.newBlankHint}</span>
          <button type="submit" className="btn btn-secondary btn-sm">
            <FilePlus2 aria-hidden />
            {text.editor.newBlank}
          </button>
        </form>
      </section>

      <section className="space-y-3">
        <div className="space-y-1">
          <h2 className="section-title">{text.list.title}</h2>
          {resumes && resumes.length > 1 && <p className="text-sm text-fg-subtle">{text.list.primaryHint}</p>}
        </div>
        {!resumes?.length ? (
          <EmptyState icon={Inbox} title={text.list.empty} />
        ) : (
          <ul className="space-y-2">
            {resumes.map((resume, i) => {
              const review = resume.resume_reviews[0];
              return (
                <li key={resume.id} className="animate-rise" style={{ animationDelay: `${i * 40}ms` }}>
                  {/* The title link covers the whole card; the primary button sits above it */}
                  <div className="card group relative flex items-center gap-4 p-4 transition-colors hover:border-line-strong hover:bg-raised has-[a:focus-visible]:outline-2 has-[a:focus-visible]:outline-brand-400">
                    <div className="hidden sm:block">
                      <IconTile icon={resume.source === "linkedin" ? Briefcase : FileText} color={resume.is_primary ? "brand" : "slate"} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <Link
                        href={`/${locale}/cv/${resume.id}`}
                        className="block truncate font-medium text-fg outline-none after:absolute after:inset-0 after:rounded-xl group-hover:text-brand-300"
                      >
                        {resume.title || text.defaultTitle}
                      </Link>
                      <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs text-fg-subtle">
                        {resume.is_primary ? (
                          <span className="chip tone-brand">
                            <Star aria-hidden className="fill-current" />
                            {text.list.primary}
                          </span>
                        ) : (
                          <SetPrimaryButton resumeId={resume.id} label={text.list.makePrimary} hint={text.list.primaryHint} compact />
                        )}
                        {resume.source === "linkedin" && <span className="chip">{text.list.linkedin}</span>}
                        <span>
                          {t(text.list.uploaded, { date: formatDate(resume.created_at, locale) ?? "" })}
                          {resume.file_type && ` · ${resume.file_type.toUpperCase()}`}
                        </span>
                      </div>
                    </div>
                    {review ? (
                      <ScoreBadge score={Number(review.overall)} />
                    ) : (
                      <span className="chip">{text.list.noReview}</span>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
