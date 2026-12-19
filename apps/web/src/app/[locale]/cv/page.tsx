import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { AiBadge, EmptyState, IconTile, PageHeader } from "@/components/ui";
import { getDictionary, getLocale, t, type Dictionary } from "@/i18n";
import type { Locale } from "@/i18n/config";
import { getCurrentUser } from "@/lib/auth";
import { formatDate } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { ScoreBadge } from "./score";
import { createBlankResume } from "./actions";
import { UploadForm } from "./upload-form";

export async function generateMetadata(): Promise<Metadata> {
  const dict = await getDictionary();
  return { title: dict.cv.title, robots: { index: false } };
}

export default async function CvPage() {
  const locale = await getLocale();
  const dict = await getDictionary(locale);
  return (
    <div className="mx-auto max-w-5xl space-y-8 px-4 py-8 lg:px-8">
      <PageHeader icon="📄" title={dict.cv.title} subtitle={dict.cv.subtitle} />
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
    .order("created_at", { ascending: false })
    .order("created_at", { referencedTable: "resume_reviews", ascending: false })
    .limit(1, { referencedTable: "resume_reviews" });
  const text = dict.cv;

  return (
    <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <section className="ai-card space-y-4 p-6">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-xl font-black text-slate-800">{text.upload.title}</h2>
          <AiBadge />
        </div>
        <p className="text-sm font-semibold text-slate-500">{text.upload.hint}</p>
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
        <form action={createBlankResume} className="flex flex-wrap items-center gap-3 border-t-2 border-dashed border-slate-100 pt-4 text-sm">
          <input type="hidden" name="locale" value={locale} />
          <span className="font-semibold text-slate-500">{text.editor.newBlankHint}</span>
          <button type="submit" className="btn btn-secondary btn-sm">
            ✏️ {text.editor.newBlank}
          </button>
        </form>
      </section>

      <section className="space-y-3">
        <h2 className="text-xl font-black text-slate-800">{text.list.title}</h2>
        {!resumes?.length ? (
          <EmptyState icon="📭" title={text.list.empty} />
        ) : (
          <ul className="space-y-3">
            {resumes.map((resume, i) => {
              const review = resume.resume_reviews[0];
              return (
                <li key={resume.id} className="animate-rise" style={{ animationDelay: `${i * 60}ms` }}>
                  <Link
                    href={`/${locale}/cv/${resume.id}`}
                    className="card group flex items-center gap-4 p-4 transition-transform hover:-translate-y-0.5 hover:border-brand-300"
                  >
                    <IconTile icon={resume.source === "linkedin" ? "💼" : "📄"} color={resume.is_primary ? "brand" : "slate"} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-extrabold text-slate-800 group-hover:text-brand-700">{resume.title || text.defaultTitle}</p>
                      <p className="flex flex-wrap items-center gap-1.5 text-xs font-semibold text-slate-500">
                        {resume.is_primary && <span className="chip bg-brand-100 text-brand-800">⭐ {text.list.primary}</span>}
                        {resume.source === "linkedin" && <span className="chip bg-sky-100 text-sky-800">{text.list.linkedin}</span>}
                        {t(text.list.uploaded, { date: formatDate(resume.created_at, locale) ?? "" })} · {resume.file_type?.toUpperCase()}
                      </p>
                    </div>
                    {review ? (
                      <ScoreBadge score={Number(review.overall)} />
                    ) : (
                      <span className="chip bg-slate-100 text-slate-500">{text.list.noReview}</span>
                    )}
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
