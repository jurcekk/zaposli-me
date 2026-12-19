import { RotateCcw, Search } from "lucide-react";
import type { Dictionary } from "@/i18n";
import type { Locale } from "@/i18n/config";
import { CATEGORIES, CITIES, SENIORITIES, WORK_MODES, type JobFilters } from "@/lib/jobs";

const selectClass = "field text-sm";

/** Plain GET form: works without JavaScript and the URL can be shared. */
export function JobFiltersForm({ filters, locale, dict }: { filters: JobFilters; locale: Locale; dict: Dictionary }) {
  return (
    <form action={`/${locale}/jobs`} method="get" role="search" className="card space-y-3 p-4">
      <div className="flex gap-2">
        <div className="relative flex-1">
          <Search aria-hidden className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-fg-subtle" />
          <input
            type="search"
            name="q"
            defaultValue={filters.q}
            placeholder={dict.jobs.searchPlaceholder}
            aria-label={dict.jobs.search}
            className="field w-full pl-9 text-sm"
          />
        </div>
        <button type="submit" className="btn btn-primary">
          {dict.jobs.search}
        </button>
      </div>
      <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
        <label className="space-y-1.5 text-xs font-medium text-fg-subtle">
          <span>{dict.jobs.city}</span>
          <select name="city" defaultValue={filters.city ?? ""} className={selectClass}>
            <option value="">{dict.jobs.allCities}</option>
            {CITIES.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
        </label>
        <label className="space-y-1.5 text-xs font-medium text-fg-subtle">
          <span>{dict.jobs.workMode}</span>
          <select name="mode" defaultValue={filters.mode ?? ""} className={selectClass}>
            <option value="">{dict.jobs.anyWorkMode}</option>
            {WORK_MODES.map((m) => (
              <option key={m} value={m}>{dict.workMode[m]}</option>
            ))}
          </select>
        </label>
        <label className="space-y-1.5 text-xs font-medium text-fg-subtle">
          <span>{dict.jobs.seniority}</span>
          <select name="level" defaultValue={filters.seniority ?? ""} className={selectClass}>
            <option value="">{dict.jobs.anySeniority}</option>
            {SENIORITIES.map((s) => (
              <option key={s} value={s}>{dict.seniority[s]}</option>
            ))}
          </select>
        </label>
        <label className="space-y-1.5 text-xs font-medium text-fg-subtle">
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
        <label className="flex cursor-pointer items-center gap-2 text-fg-muted">
          <input type="checkbox" name="abroad" value="1" defaultChecked={filters.abroad} className="check" />
          {dict.jobs.remoteAbroad}
        </label>
        <a href={`/${locale}/jobs`} className="inline-flex items-center gap-1.5 text-fg-subtle transition-colors hover:text-fg">
          <RotateCcw aria-hidden className="size-3.5" />
          {dict.jobs.reset}
        </a>
      </div>
    </form>
  );
}
