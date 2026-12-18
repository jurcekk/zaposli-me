import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { getDictionary, getLocale, plural, t, type Dictionary } from "@/i18n";
import type { Locale } from "@/i18n/config";
import { filtersToSearchParams, listJobs, PAGE_SIZE, parseFilters } from "@/lib/jobs";
import { JobCard } from "@/components/job-card";
import { JobFiltersForm } from "@/components/job-filters";

export async function generateMetadata(): Promise<Metadata> {
  const dict = await getDictionary();
  return { title: dict.jobs.title };
}

export default async function JobsPage({ searchParams }: PageProps<"/[locale]/jobs">) {
  const locale = await getLocale();
  const dict = await getDictionary(locale);
  return (
    <div className="mx-auto max-w-6xl px-4 py-8">
      <h1 className="mb-6 text-2xl font-bold">{dict.jobs.title}</h1>
      <Suspense fallback={<p className="text-sm text-slate-500">{dict.jobs.loading}</p>}>
        <JobResults searchParams={searchParams} locale={locale} dict={dict} />
      </Suspense>
    </div>
  );
}

async function JobResults({
  searchParams,
  locale,
  dict,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
  locale: Locale;
  dict: Dictionary;
}) {
  const filters = parseFilters(await searchParams);
  const { jobs, total } = await listJobs(filters);
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const pageHref = (page: number) => {
    const sp = filtersToSearchParams({ ...filters, page });
    const query = sp.toString();
    return `/${locale}/jobs${query ? `?${query}` : ""}`;
  };
  const linkedinQuery = encodeURIComponent(filters.q ?? "software developer");

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_280px]">
      <div className="space-y-4">
        <JobFiltersForm filters={filters} locale={locale} dict={dict} />
        <p className="text-sm text-slate-500">{plural(dict.jobs.count, total, locale)}</p>
        {jobs.length === 0 ? (
          <p className="rounded-lg border border-dashed border-slate-300 p-8 text-center text-slate-500">
            {dict.jobs.empty}
          </p>
        ) : (
          <div className="space-y-3">
            {jobs.map((job) => (
              <JobCard key={job.id} job={job} locale={locale} dict={dict} />
            ))}
          </div>
        )}
        {pages > 1 && (
          <nav className="flex items-center justify-between pt-2 text-sm">
            {filters.page > 1 ? (
              <Link href={pageHref(filters.page - 1)} className="text-indigo-700 hover:underline">
                ← {dict.jobs.prev}
              </Link>
            ) : (
              <span />
            )}
            <span className="text-slate-500">
              {t(dict.jobs.page, { page: filters.page })} / {pages}
            </span>
            {filters.page < pages ? (
              <Link href={pageHref(filters.page + 1)} className="text-indigo-700 hover:underline">
                {dict.jobs.next} →
              </Link>
            ) : (
              <span />
            )}
          </nav>
        )}
      </div>
      <aside className="space-y-3">
        <div className="rounded-lg border border-slate-200 bg-white p-4 text-sm">
          <a
            href={`https://www.linkedin.com/jobs/search/?keywords=${linkedinQuery}&location=Serbia`}
            target="_blank"
            rel="noopener noreferrer"
            className="font-medium text-indigo-700 hover:underline"
          >
            {dict.jobs.linkedin} ↗
          </a>
          <p className="mt-2 text-slate-500">{dict.jobs.linkedinHint}</p>
        </div>
      </aside>
    </div>
  );
}
