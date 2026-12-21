import type { Metadata } from "next";
import { Suspense } from "react";
import { Briefcase, FilePlus2, FileText, Inbox, Star } from "lucide-react";
import { AiBadge, EmptyState, IconTile, PageHeader } from "@/components/ui";
import { getDictionary, getLocale, t, type Dictionary } from "@/i18n";
import type { Locale } from "@/i18n/config";
import { getDb } from "@/lib/db";
import { formatDate } from "@/lib/format";
import { resumeOptions } from "@/lib/resume/options";
import { ScoreBadge } from "./score";
import { createBlankResume } from "./actions";
import { PrimarySelect } from "./primary-cv";
import { ResumeTitle } from "./resume-title";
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
  const db = await getDb();
  const resumes = db.all<{
    id: string;
    title: string | null;
    source: string;
    file_type: string | null;
    language: string | null;
    is_primary: boolean;
    created_at: string;
    overall: number | null; // of the newest review
  }>(
    `select r.id, r.title, r.source, r.file_type, r.language, r.is_primary, r.created_at,
            (select overall from resume_reviews where resume_id = r.id order by created_at desc limit 1) as overall
     from resumes r order by r.is_primary desc, r.created_at desc`,
  );
  const options = await resumeOptions(locale, dict);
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
          locale={locale}
          labels={{
            choose: text.upload.choose,
            hint: text.upload.dropHint,
            name: text.upload.name,
            namePlaceholder: text.upload.namePlaceholder,
            nameHint: text.upload.nameHint,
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
        <h2 className="section-title">{text.list.title}</h2>
        {options.length > 1 && (
          <div className="card p-4">
            <PrimarySelect resumes={options} label={text.list.primarySelect} hint={text.list.primaryHint} />
          </div>
        )}
        {!resumes?.length ? (
          <EmptyState icon={Inbox} title={text.list.empty} />
        ) : (
          <ul className="space-y-2">
            {resumes.map((resume, i) => {
              return (
                <li key={resume.id} className="animate-rise" style={{ animationDelay: `${i * 40}ms` }}>
                  {/* The title link covers the whole card; the rename button sits above it */}
                  <div className="card group relative flex flex-wrap items-center gap-x-4 gap-y-3 p-4 sm:flex-nowrap transition-colors hover:border-line-strong hover:bg-raised has-[a:focus-visible]:outline-2 has-[a:focus-visible]:outline-brand-400">
                    <div className="hidden sm:block">
                      <IconTile icon={resume.source === "linkedin" ? Briefcase : FileText} color={resume.is_primary ? "brand" : "slate"} />
                    </div>
                    <div className="min-w-0 flex-1 basis-60 sm:basis-0">
                      <ResumeTitle
                        resumeId={resume.id}
                        title={resume.title}
                        fallback={text.defaultTitle}
                        href={`/${locale}/cv/${resume.id}`}
                        labels={text.rename}
                      />
                      <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-fg-subtle">
                        {resume.is_primary && (
                          <span className="chip tone-brand">
                            <Star aria-hidden className="fill-current" />
                            {text.list.primary}
                          </span>
                        )}
                        {resume.source === "linkedin" && <span className="chip">{text.list.linkedin}</span>}
                        <span>
                          {t(text.list.uploaded, { date: formatDate(resume.created_at, locale) ?? "" })}
                          {resume.file_type && ` · ${resume.file_type.toUpperCase()}`}
                        </span>
                      </div>
                    </div>
                    {/* Out of the way while the CV is being renamed */}
                    <div className="shrink-0 group-has-[form]:hidden">
                      {resume.overall != null ? <ScoreBadge score={resume.overall} /> : <span className="chip">{text.list.noReview}</span>}
                    </div>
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
