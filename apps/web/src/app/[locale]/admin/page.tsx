import Link from "next/link";
import { Suspense } from "react";
import { getDictionary, getLocale, type Dictionary } from "@/i18n";
import type { Locale } from "@/i18n/config";
import { adminOverview, requireAdmin } from "@/lib/admin";
import { formatDateTime } from "@/lib/format";

export default async function AdminPage() {
  const locale = await getLocale();
  const dict = await getDictionary(locale);
  return (
    <div className="space-y-8">
      <h1 className="text-2xl font-bold">{dict.admin.overview.title}</h1>
      <Suspense fallback={<p className="text-sm text-slate-500">{dict.common.loading}</p>}>
        <Overview locale={locale} dict={dict} />
      </Suspense>
    </div>
  );
}

async function Overview({ locale, dict }: { locale: Locale; dict: Dictionary }) {
  await requireAdmin();
  const { activeJobs, jobsBySource, companies, runs } = await adminOverview();
  const text = dict.admin.overview;

  return (
    <>
      <section className="grid gap-4 sm:grid-cols-4">
        <Stat label={text.activeJobs} value={activeJobs} />
        {companies.map(({ status, count }) => (
          <Stat
            key={status}
            label={`${text.companies}: ${dict.admin.companies.status[status].toLowerCase()}`}
            value={count}
            href={`/${locale}/admin/companies?status=${status}`}
          />
        ))}
      </section>

      <section className="space-y-3">
        <h2 className="font-semibold">{text.jobsBySource}</h2>
        <ul className="flex flex-wrap gap-2 text-sm">
          {jobsBySource.map(({ source, count }) => (
            <li key={source} className="rounded-md border border-slate-200 bg-white px-3 py-1.5">
              <span className="text-slate-500">{source}</span>{" "}
              <span className="font-semibold tabular-nums">{count}</span>
            </li>
          ))}
        </ul>
      </section>

      <section className="space-y-3">
        <div className="flex items-baseline justify-between">
          <h2 className="font-semibold">{text.runs}</h2>
          <Link href={`/${locale}/admin/companies`} className="text-sm text-indigo-700 hover:underline">
            {text.manageCompanies}
          </Link>
        </div>
        {runs.length === 0 ? (
          <p className="text-sm text-slate-500">{text.noRuns}</p>
        ) : (
          <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-3 py-2 font-medium">{text.source}</th>
                  <th className="px-3 py-2 font-medium">{text.started}</th>
                  <th className="px-3 py-2 font-medium">{text.stats}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {runs.map((run) => (
                  <tr key={run.id} className="align-top">
                    <td className="px-3 py-2 font-medium">{run.source}</td>
                    <td className="whitespace-nowrap px-3 py-2 text-slate-600">{formatDateTime(run.started_at, locale)}</td>
                    <td className="px-3 py-2">
                      {run.error ? (
                        <span className="text-red-700">
                          {text.error}: {run.error}
                        </span>
                      ) : run.finished_at ? (
                        <RunStats stats={run.stats} />
                      ) : (
                        <span className="text-amber-700">…</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}

function Stat({ label, value, href }: { label: string; value: number; href?: string }) {
  const body = (
    <>
      <p className="text-xs text-slate-500">{label}</p>
      <p className="mt-1 text-2xl font-semibold tabular-nums">{value}</p>
    </>
  );
  const className = "block rounded-lg border border-slate-200 bg-white p-4";
  return href ? (
    <Link href={href} className={`${className} hover:border-indigo-300`}>
      {body}
    </Link>
  ) : (
    <div className={className}>{body}</div>
  );
}

function RunStats({ stats }: { stats: unknown }) {
  if (!stats || typeof stats !== "object") return null;
  return (
    <span className="text-slate-600">
      {Object.entries(stats as Record<string, unknown>)
        .filter(([, value]) => typeof value === "number" || typeof value === "string")
        .map(([key, value]) => `${key} ${value}`)
        .join(" · ")}
    </span>
  );
}
