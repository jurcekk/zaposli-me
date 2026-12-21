import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Briefcase, ChevronLeft, ChevronRight, ExternalLink, SearchX } from "lucide-react";
import { getDictionary, getLocale, plural, t, type Dictionary } from "@/i18n";
import type { Locale } from "@/i18n/config";
import { filtersToSearchParams, listJobs, PAGE_SIZE, parseFilters } from "@/lib/jobs";
import { JobCard } from "@/components/job-card";
import { JobFiltersForm } from "@/components/job-filters";
import { EmptyState, PageHeader } from "@/components/ui";

export async function generateMetadata(): Promise<Metadata> {
  const dict = await getDictionary();
  return { title: dict.jobs.title };
}

export default async function JobsPage({ searchParams }: PageProps<"/[locale]/jobs">) {
  const locale = await getLocale();
  const dict = await getDictionary(locale);
  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-10 sm:px-6">
      <PageHeader icon={Briefcase} title={dict.jobs.title} />
      <Suspense fallback={<div className="skeleton h-64" />}>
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
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_280px]">
      <div className="space-y-4">
        <JobFiltersForm filters={filters} locale={locale} dict={dict} />
        <p className="text-sm text-fg-subtle" aria-live="polite">{plural(dict.jobs.count, total, locale)}</p>
        {jobs.length === 0 ? (
          <EmptyState icon={SearchX} title={dict.jobs.empty} />
        ) : (
          <div className="space-y-2">
            {jobs.map((job) => (
              <JobCard key={job.id} job={job} locale={locale} dict={dict} />
            ))}
          </div>
        )}
        {pages > 1 && (
          <nav className="flex items-center justify-between pt-2 text-sm">
            {filters.page > 1 ? (
              <Link href={pageHref(filters.page - 1)} className="btn btn-secondary btn-sm">
                <ChevronLeft aria-hidden />
                {dict.jobs.prev}
              </Link>
            ) : (
              <span />
            )}
            <span className="font-mono text-xs tabular-nums text-fg-subtle">
              {t(dict.jobs.page, { page: filters.page })} / {pages}
            </span>
            {filters.page < pages ? (
              <Link href={pageHref(filters.page + 1)} className="btn btn-secondary btn-sm">
                {dict.jobs.next}
                <ChevronRight aria-hidden />
              </Link>
            ) : (
              <span />
            )}
          </nav>
        )}
      </div>
      <aside className="space-y-3 lg:sticky lg:top-[4.5rem] lg:self-start">
        <div className="card p-4 text-sm">
          <a
            href={`https://www.linkedin.com/jobs/search/?keywords=${linkedinQuery}&location=Serbia`}
            target="_blank"
            rel="noopener noreferrer"
            className="link inline-flex items-center gap-1.5"
          >
            {dict.jobs.linkedin}
            <ExternalLink aria-hidden className="size-3.5" />
          </a>
          <p className="mt-2 text-fg-subtle">{dict.jobs.linkedinHint}</p>
        </div>
      </aside>
    </div>
  );
}
