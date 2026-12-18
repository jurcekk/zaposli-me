import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { getDictionary, getLocale, t, type Dictionary } from "@/i18n";
import type { Locale } from "@/i18n/config";
import { getCurrentUser } from "@/lib/auth";
import { formatDate } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { getQuota } from "@/lib/usage";
import { ScoreBadge } from "./score";
import { createBlankResume } from "./actions";
import { UploadForm } from "./upload-form";

// Parsing and reviewing a CV calls OpenAI twice
export const maxDuration = 120;

export async function generateMetadata(): Promise<Metadata> {
  const dict = await getDictionary();
  return { title: dict.cv.title, robots: { index: false } };
}

export default async function CvPage() {
  const locale = await getLocale();
  const dict = await getDictionary(locale);
  return (
    <div className="mx-auto max-w-4xl space-y-8 px-4 py-8">
      <header className="space-y-1">
        <h1 className="text-2xl font-bold">{dict.cv.title}</h1>
        <p className="text-slate-600">{dict.cv.subtitle}</p>
      </header>
      <Suspense fallback={<p className="text-sm text-slate-500">{dict.common.loading}</p>}>
        <CvContent locale={locale} dict={dict} />
      </Suspense>
    </div>
  );
}

async function CvContent({ locale, dict }: { locale: Locale; dict: Dictionary }) {
  const user = await getCurrentUser();
  if (!user) notFound(); // the proxy sends signed-out visitors to the login page first
  const supabase = await createClient();
  const [{ data: resumes }, { data: profile }, quota] = await Promise.all([
    supabase
      .from("resumes")
      .select("id, title, source, file_type, language, is_primary, created_at, resume_reviews(overall, created_at)")
      .order("created_at", { ascending: false })
      .order("created_at", { referencedTable: "resume_reviews", ascending: false })
      .limit(1, { referencedTable: "resume_reviews" }),
    supabase.from("profiles").select("consent_cv_processing_at").eq("id", user.id).single(),
    getQuota(user, "review"),
  ]);
  const text = dict.cv;

  return (
    <>
      <section className="rounded-lg border border-slate-200 bg-white p-5">
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="font-semibold">{text.upload.title}</h2>
          {quota.limit !== null && (
            <span className="text-xs text-slate-500">{t(text.upload.quota, { used: quota.used, limit: quota.limit })}</span>
          )}
        </div>
        <p className="mb-4 text-sm text-slate-500">{text.upload.hint}</p>
        <UploadForm
          userId={user.id}
          locale={locale}
          needsConsent={!profile?.consent_cv_processing_at}
          disabled={!quota.allowed}
          labels={{
            choose: text.upload.choose,
            submit: text.upload.submit,
            consent: text.upload.consent,
            uploading: text.upload.uploading,
            processing: text.upload.processing,
            errors: text.errors,
          }}
        />
        {!quota.allowed && <p className="mt-3 text-sm text-amber-700">{text.errors.quota}</p>}
        <form action={createBlankResume} className="mt-4 flex flex-wrap items-center gap-3 border-t border-slate-100 pt-4 text-sm">
          <input type="hidden" name="locale" value={locale} />
          <span className="text-slate-500">{text.editor.newBlankHint}</span>
          <button type="submit" className="rounded-md bg-white px-3 py-1.5 font-medium text-indigo-700 ring-1 ring-indigo-200 hover:bg-indigo-50">
            {text.editor.newBlank}
          </button>
        </form>
      </section>

      <section className="space-y-3">
        <h2 className="font-semibold">{text.list.title}</h2>
        {!resumes?.length ? (
          <p className="rounded-lg border border-dashed border-slate-300 p-6 text-center text-sm text-slate-500">{text.list.empty}</p>
        ) : (
          <ul className="space-y-2">
            {resumes.map((resume) => {
              const review = resume.resume_reviews[0];
              return (
                <li key={resume.id}>
                  <Link
                    href={`/${locale}/cv/${resume.id}`}
                    className="flex items-center justify-between gap-4 rounded-lg border border-slate-200 bg-white p-4 hover:border-indigo-300"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-medium">
                        {resume.title || text.defaultTitle}
                        {resume.is_primary && (
                          <span className="ml-2 rounded bg-indigo-50 px-1.5 py-0.5 text-xs font-normal text-indigo-700">{text.list.primary}</span>
                        )}
                        {resume.source === "linkedin" && (
                          <span className="ml-2 rounded bg-sky-50 px-1.5 py-0.5 text-xs font-normal text-sky-700">{text.list.linkedin}</span>
                        )}
                      </p>
                      <p className="text-xs text-slate-500">
                        {t(text.list.uploaded, { date: formatDate(resume.created_at, locale) ?? "" })} · {resume.file_type?.toUpperCase()}
                      </p>
                    </div>
                    {review ? (
                      <ScoreBadge score={Number(review.overall)} />
                    ) : (
                      <span className="text-xs text-slate-400">{text.list.noReview}</span>
                    )}
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </>
  );
}
