import Link from "next/link";
import { Suspense } from "react";
import { getDictionary, getLocale, type Dictionary } from "@/i18n";
import type { Locale } from "@/i18n/config";
import { listJobs } from "@/lib/jobs";
import { JobCard } from "@/components/job-card";

export default async function HomePage() {
  const locale = await getLocale();
  const dict = await getDictionary(locale);

  const features = [
    { title: dict.home.featureScoreTitle, text: dict.home.featureScoreText },
    { title: dict.home.featureMatchTitle, text: dict.home.featureMatchText },
    { title: dict.home.featureTailorTitle, text: dict.home.featureTailorText },
  ];

  return (
    <div className="mx-auto max-w-6xl px-4 py-12">
      <section className="max-w-3xl space-y-5">
        <h1 className="text-4xl font-bold tracking-tight text-slate-900 md:text-5xl">{dict.home.headline}</h1>
        <p className="text-lg text-slate-600">{dict.home.subhead}</p>
        <div className="flex flex-wrap gap-3">
          <Link href={`/${locale}/jobs`} className="rounded-md bg-indigo-600 px-4 py-2 font-medium text-white hover:bg-indigo-500">
            {dict.home.ctaJobs}
          </Link>
          <Link href={`/${locale}/login`} className="rounded-md border border-slate-300 bg-white px-4 py-2 font-medium text-slate-800 hover:border-slate-400">
            {dict.home.ctaCv}
          </Link>
        </div>
      </section>

      <section className="mt-12 grid gap-4 md:grid-cols-3">
        {features.map((f) => (
          <div key={f.title} className="rounded-lg border border-slate-200 bg-white p-5">
            <h2 className="font-semibold text-slate-900">{f.title}</h2>
            <p className="mt-2 text-sm text-slate-600">{f.text}</p>
          </div>
        ))}
      </section>

      <section className="mt-12">
        <div className="mb-4 flex items-baseline justify-between">
          <h2 className="text-xl font-semibold">{dict.home.latestJobs}</h2>
          <Link href={`/${locale}/jobs`} className="text-sm text-indigo-700 hover:underline">
            {dict.home.allJobs} →
          </Link>
        </div>
        <Suspense fallback={<p className="text-sm text-slate-500">{dict.jobs.loading}</p>}>
          <LatestJobs locale={locale} dict={dict} />
        </Suspense>
      </section>
    </div>
  );
}

async function LatestJobs({ locale, dict }: { locale: Locale; dict: Dictionary }) {
  const { jobs } = await listJobs({ page: 1 });
  return (
    <div className="grid gap-3 md:grid-cols-2">
      {jobs.slice(0, 6).map((job) => (
        <JobCard key={job.id} job={job} locale={locale} dict={dict} />
      ))}
    </div>
  );
}
