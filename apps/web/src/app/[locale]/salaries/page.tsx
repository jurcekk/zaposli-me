import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { getDictionary, getLocale, t, type Dictionary } from "@/i18n";
import type { Locale } from "@/i18n/config";
import { CATEGORIES, SENIORITIES } from "@/lib/jobs";
import { parseSalaryFilters, SALARY_CITIES, salaryOverview, salaryRanges, type SalaryRange } from "@/lib/salaries";

export async function generateMetadata(): Promise<Metadata> {
  const dict = await getDictionary();
  return { title: dict.salaries.title, description: dict.salaries.subtitle };
}

export default async function SalariesPage({ searchParams }: PageProps<"/[locale]/salaries">) {
  const locale = await getLocale();
  const dict = await getDictionary(locale);
  return (
    <div className="mx-auto max-w-5xl space-y-6 px-4 py-8">
      <header className="space-y-1">
        <h1 className="text-2xl font-bold">{dict.salaries.title}</h1>
        <p className="text-slate-600">{dict.salaries.subtitle}</p>
      </header>
      <Suspense fallback={<p className="text-sm text-slate-500">{dict.common.loading}</p>}>
        <Salaries searchParams={searchParams} locale={locale} dict={dict} />
      </Suspense>
      <p className="text-xs text-slate-500">{dict.salaries.method}</p>
    </div>
  );
}

const eur = (value: number, locale: Locale) =>
  new Intl.NumberFormat(locale === "sr" ? "sr-Latn-RS" : "en-GB", { style: "currency", currency: "EUR", maximumFractionDigits: 0 }).format(value);

function RangeCard({ range, scaleMax, locale, dict }: { range: SalaryRange; scaleMax: number; locale: Locale; dict: Dictionary }) {
  const pct = (value: number) => `${Math.min(100, (value / scaleMax) * 100)}%`;
  return (
    <div className="space-y-3 rounded-lg border border-slate-200 bg-white p-5">
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="font-semibold">{dict.salaries.types[range.type]}</h3>
        <span className="text-xs text-slate-500">{t(dict.salaries.sample, { count: range.sampleSize })}</span>
      </div>
      <p className="text-3xl font-bold tabular-nums">{eur(range.median, locale)}</p>
      <p className="text-sm text-slate-600">{dict.salaries.median}</p>
      <div className="relative h-2 rounded bg-slate-100" aria-hidden>
        <div className="absolute h-2 rounded bg-indigo-300" style={{ left: pct(range.p25), width: `calc(${pct(range.p75)} - ${pct(range.p25)})` }} />
        <div className="absolute -top-1 h-4 w-1 rounded bg-indigo-700" style={{ left: pct(range.median) }} />
      </div>
      <p className="text-sm text-slate-600">{t(dict.salaries.range, { low: eur(range.p25, locale), high: eur(range.p75, locale) })}</p>
    </div>
  );
}

async function Salaries({
  searchParams,
  locale,
  dict,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
  locale: Locale;
  dict: Dictionary;
}) {
  const filters = parseSalaryFilters(await searchParams);
  const [ranges, overview] = await Promise.all([salaryRanges(filters), salaryOverview()]);
  const text = dict.salaries;
  const select = "rounded-md border border-slate-300 bg-white px-3 py-2 text-sm";
  const scaleMax = Math.max(1, ...ranges.map((range) => range.p75)) * 1.15;
  // Net is what Serbian IT postings usually state; fall back to whatever type has data
  const overviewRows = overview.rows.filter((row) => row.salary_type === "net");
  const tableRows = overviewRows.length ? overviewRows : overview.rows;

  return (
    <div className="space-y-6">
      <form className="flex flex-wrap items-end gap-3 rounded-lg border border-slate-200 bg-white p-4">
        <label className="space-y-1 text-sm">
          <span className="block text-slate-600">{dict.jobs.category}</span>
          <select name="category" defaultValue={filters.category ?? ""} className={select}>
            <option value="">{dict.jobs.anyCategory}</option>
            {CATEGORIES.map((category) => (
              <option key={category} value={category}>
                {dict.category[category]}
              </option>
            ))}
          </select>
        </label>
        <label className="space-y-1 text-sm">
          <span className="block text-slate-600">{dict.jobs.seniority}</span>
          <select name="seniority" defaultValue={filters.seniority ?? ""} className={select}>
            <option value="">{dict.jobs.anySeniority}</option>
            {SENIORITIES.map((seniority) => (
              <option key={seniority} value={seniority}>
                {dict.seniority[seniority]}
              </option>
            ))}
          </select>
        </label>
        <label className="space-y-1 text-sm">
          <span className="block text-slate-600">{dict.jobs.city}</span>
          <select name="city" defaultValue={filters.city ?? ""} className={select}>
            <option value="">{dict.jobs.allCities}</option>
            {SALARY_CITIES.map((city) => (
              <option key={city} value={city}>
                {city === "Remote" ? dict.workMode.remote : city}
              </option>
            ))}
          </select>
        </label>
        <button type="submit" className="rounded-md bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-500">
          {text.show}
        </button>
      </form>

      {ranges.length ? (
        <div className="grid gap-4 md:grid-cols-3">
          {ranges.map((range) => (
            <RangeCard key={range.type} range={range} scaleMax={scaleMax} locale={locale} dict={dict} />
          ))}
        </div>
      ) : (
        <div className="rounded-lg border border-dashed border-slate-300 p-6 text-sm text-slate-600">
          <p>{text.notEnough}</p>
          <p className="mt-1">{t(text.collected, { count: overview.sampleCount })}</p>
        </div>
      )}

      {tableRows.length > 0 && (
        <section className="space-y-2">
          <h2 className="text-lg font-semibold">{text.overview}</h2>
          <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-left text-slate-600">
                <tr>
                  <th className="px-4 py-2 font-medium">{dict.jobs.category}</th>
                  <th className="px-4 py-2 font-medium">{dict.jobs.seniority}</th>
                  <th className="px-4 py-2 text-right font-medium">{text.median}</th>
                  <th className="px-4 py-2 text-right font-medium">{text.postings}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {tableRows.map((row) => (
                  <tr key={`${row.category}-${row.seniority}-${row.salary_type}`}>
                    <td className="px-4 py-2">
                      <Link href={`/${locale}/salaries?category=${row.category}&seniority=${row.seniority}`} className="text-indigo-700 hover:underline">
                        {dict.category[row.category]}
                      </Link>
                    </td>
                    <td className="px-4 py-2">{dict.seniority[row.seniority]}</td>
                    <td className="px-4 py-2 text-right tabular-nums">
                      {eur(row.median, locale)} <span className="text-xs text-slate-500">{text.typesShort[row.salary_type as SalaryRange["type"]]}</span>
                    </td>
                    <td className="px-4 py-2 text-right tabular-nums text-slate-500">{row.sample_size}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
