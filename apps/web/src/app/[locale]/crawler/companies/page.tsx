import Link from "next/link";
import { Suspense } from "react";
import { getDictionary, getLocale, type Dictionary } from "@/i18n";
import type { Locale } from "@/i18n/config";
import {
  COMPANIES_PAGE_SIZE,
  COMPANY_STATUSES,
  listCompanies,
  parseCompanyFilters,
  type CompanyFilters,
  type CompanyRow,
  type CompanyStatus,
} from "@/lib/crawler";
import { requireUser } from "@/lib/auth";
import { formatDateTime } from "@/lib/format";
import { addCompany, setCompanyStatus, updateCompanyLinks } from "./actions";
import { PageHeader } from "@/components/ui";

const inputClass = "field py-1.5 text-sm";
const buttonClass = "btn btn-sm";

export default async function CompaniesPage({ searchParams }: PageProps<"/[locale]/crawler/companies">) {
  const locale = await getLocale();
  const dict = await getDictionary(locale);
  return (
    <div className="space-y-6">
      <PageHeader icon="🏢" color="orange" title={dict.crawler.companies.title} />
      <Suspense fallback={<div className="skeleton h-64" />}>
        <Companies searchParams={searchParams} locale={locale} dict={dict} />
      </Suspense>
    </div>
  );
}

async function Companies({
  searchParams,
  locale,
  dict,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
  locale: Locale;
  dict: Dictionary;
}) {
  await requireUser();
  const filters = parseCompanyFilters(await searchParams);
  const { companies, total, counts } = await listCompanies(filters);
  const text = dict.crawler.companies;
  const pages = Math.max(1, Math.ceil(total / COMPANIES_PAGE_SIZE));
  const href = (next: Partial<CompanyFilters>) => {
    const merged = { ...filters, ...next };
    const sp = new URLSearchParams({ status: merged.status });
    if (merged.q) sp.set("q", merged.q);
    if (merged.page > 1) sp.set("page", String(merged.page));
    return `/${locale}/crawler/companies?${sp}`;
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        {COMPANY_STATUSES.map((status) => (
          <Link
            key={status}
            href={href({ status, page: 1 })}
            className={`rounded-full border-2 px-3.5 py-1 text-sm font-bold ${
              status === filters.status ? "border-brand-300 bg-brand-50 text-brand-700" : "border-slate-200 bg-white text-slate-500 hover:text-slate-700"
            }`}
          >
            {text.status[status]} <span className="tabular-nums opacity-75">{counts[status]}</span>
          </Link>
        ))}
        <form action={`/${locale}/crawler/companies`} method="get" className="ml-auto flex gap-2">
          <input type="hidden" name="status" value={filters.status} />
          <input type="search" name="q" defaultValue={filters.q} placeholder={text.searchPlaceholder} className={inputClass} />
          <button type="submit" className={`${buttonClass} btn-primary`}>
            {text.search}
          </button>
        </form>
      </div>

      <AddCompanyForm dict={dict} />

      {companies.length === 0 ? (
        <p className="card border-dashed p-8 text-center text-slate-500">{text.empty}</p>
      ) : (
        <ul className="space-y-3">
          {companies.map((company) => (
            <CompanyItem key={company.id} company={company} locale={locale} dict={dict} />
          ))}
        </ul>
      )}

      {pages > 1 && (
        <nav className="flex items-center justify-between text-sm">
          {filters.page > 1 ? (
            <Link href={href({ page: filters.page - 1 })} className="link">
              {text.previous}
            </Link>
          ) : (
            <span />
          )}
          <span className="text-slate-500 tabular-nums">
            {filters.page} / {pages}
          </span>
          {filters.page < pages ? (
            <Link href={href({ page: filters.page + 1 })} className="link">
              {text.next}
            </Link>
          ) : (
            <span />
          )}
        </nav>
      )}
    </div>
  );
}

function CompanyItem({ company, locale, dict }: { company: CompanyRow; locale: Locale; dict: Dictionary }) {
  const text = dict.crawler.companies;
  const jobs = company.jobs[0]?.count ?? 0;
  const careersSource = company.careers_url_source as keyof typeof text.careersSource | null;
  const otherStatuses = COMPANY_STATUSES.filter((s) => s !== company.status);
  const statusLabel: Record<CompanyStatus, string> = { approved: text.approve, excluded: text.exclude, suggested: text.suggest };

  return (
    <li className="card p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <p className="font-bold">
            {company.source_url ? (
              <a href={company.source_url} target="_blank" rel="noopener noreferrer" className="hover:underline">
                {company.name}
              </a>
            ) : (
              company.name
            )}
            <span className="ml-2 text-xs font-normal text-slate-500">
              {text.source}: {company.source ?? "—"} · {jobs} {text.jobs}
            </span>
          </p>
          <p className="truncate text-sm text-slate-600">
            {text.website}:{" "}
            {company.website ? <ExternalLink href={company.website} /> : <span className="text-slate-400">—</span>}
          </p>
          <p className="truncate text-sm text-slate-600">
            {text.careersUrl}:{" "}
            {company.careers_url ? (
              <>
                <ExternalLink href={company.careers_url} />
                {careersSource && careersSource in text.careersSource && (
                  <span className="ml-2 text-xs text-slate-400">({text.careersSource[careersSource]})</span>
                )}
              </>
            ) : (
              <span className="text-amber-700">{text.noCareers}</span>
            )}
          </p>
          <p className="text-xs text-slate-500">
            {text.lastChecked}: {formatDateTime(company.careers_checked_at, locale) ?? text.never}
            {company.careers_error && <span className="ml-2 text-red-700">{company.careers_error}</span>}
          </p>
        </div>
        <div className="flex gap-2">
          {otherStatuses.map((status) => (
            <form key={status} action={setCompanyStatus}>
              <input type="hidden" name="id" value={company.id} />
              <input type="hidden" name="status" value={status} />
              <button
                type="submit"
                className={`${buttonClass} ${status === "approved" ? "btn-success" : "btn-secondary"}`}
              >
                {statusLabel[status]}
              </button>
            </form>
          ))}
        </div>
      </div>
      <details className="mt-3 text-sm">
        <summary className="cursor-pointer text-brand-700">{text.edit}</summary>
        <form action={updateCompanyLinks} className="mt-2 grid gap-2 sm:grid-cols-[1fr_1fr_auto]">
          <input type="hidden" name="id" value={company.id} />
          <input name="website" defaultValue={company.website ?? ""} placeholder={text.website} aria-label={text.website} className={inputClass} />
          <input
            name="careers_url"
            defaultValue={company.careers_url ?? ""}
            placeholder={text.careersUrl}
            aria-label={text.careersUrl}
            className={inputClass}
          />
          <button type="submit" className={`${buttonClass} btn-primary`}>
            {text.save}
          </button>
        </form>
      </details>
    </li>
  );
}

function AddCompanyForm({ dict }: { dict: Dictionary }) {
  const text = dict.crawler.companies;
  return (
    <details className="card p-4 text-sm">
      <summary className="cursor-pointer font-semibold text-brand-700">{text.add}</summary>
      <p className="mt-2 text-slate-500">{text.addHint}</p>
      <form action={addCompany} className="mt-3 grid gap-2 sm:grid-cols-[1fr_1fr_1fr_auto]">
        <input name="name" required minLength={2} placeholder={text.name} aria-label={text.name} className={inputClass} />
        <input name="website" placeholder={text.website} aria-label={text.website} className={inputClass} />
        <input name="careers_url" placeholder={text.careersUrl} aria-label={text.careersUrl} className={inputClass} />
        <button type="submit" className={`${buttonClass} btn-primary`}>
          {text.add}
        </button>
      </form>
    </details>
  );
}

function ExternalLink({ href }: { href: string }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className="link">
      {href.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "")}
    </a>
  );
}
