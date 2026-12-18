import type { Dictionary } from "@/i18n";
import type { Locale } from "@/i18n/config";
import { CATEGORIES, CITIES, SENIORITIES, WORK_MODES, type JobFilters } from "@/lib/jobs";

const selectClass =
  "w-full rounded-md border border-slate-300 bg-white px-2 py-1.5 text-sm focus:border-indigo-500 focus:outline-none";

/** Plain GET form: works without JavaScript and the URL can be shared. */
export function JobFiltersForm({ filters, locale, dict }: { filters: JobFilters; locale: Locale; dict: Dictionary }) {
  return (
    <form action={`/${locale}/jobs`} method="get" className="space-y-3 rounded-lg border border-slate-200 bg-white p-4">
      <div className="flex gap-2">
        <input
          type="search"
          name="q"
          defaultValue={filters.q}
          placeholder={dict.jobs.searchPlaceholder}
          className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm focus:border-indigo-500 focus:outline-none"
        />
        <button type="submit" className="rounded-md bg-indigo-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-indigo-500">
          {dict.jobs.search}
        </button>
      </div>
      <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
        <label className="space-y-1 text-xs text-slate-500">
          <span>{dict.jobs.city}</span>
          <select name="city" defaultValue={filters.city ?? ""} className={selectClass}>
            <option value="">{dict.jobs.allCities}</option>
            {CITIES.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
        </label>
        <label className="space-y-1 text-xs text-slate-500">
          <span>{dict.jobs.workMode}</span>
          <select name="mode" defaultValue={filters.mode ?? ""} className={selectClass}>
            <option value="">{dict.jobs.anyWorkMode}</option>
            {WORK_MODES.map((m) => (
              <option key={m} value={m}>{dict.workMode[m]}</option>
            ))}
          </select>
        </label>
        <label className="space-y-1 text-xs text-slate-500">
          <span>{dict.jobs.seniority}</span>
          <select name="level" defaultValue={filters.seniority ?? ""} className={selectClass}>
            <option value="">{dict.jobs.anySeniority}</option>
            {SENIORITIES.map((s) => (
              <option key={s} value={s}>{dict.seniority[s]}</option>
            ))}
          </select>
        </label>
        <label className="space-y-1 text-xs text-slate-500">
          <span>{dict.jobs.category}</span>
          <select name="category" defaultValue={filters.category ?? ""} className={selectClass}>
            <option value="">{dict.jobs.anyCategory}</option>
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>{dict.category[c]}</option>
            ))}
          </select>
        </label>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
        <label className="flex items-center gap-2 text-slate-600">
          <input type="checkbox" name="abroad" value="1" defaultChecked={filters.abroad} />
          {dict.jobs.remoteAbroad}
        </label>
        <a href={`/${locale}/jobs`} className="text-slate-500 hover:text-slate-900">
          {dict.jobs.reset}
        </a>
      </div>
    </form>
  );
}
