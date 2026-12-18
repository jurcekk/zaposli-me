import { intlLocale, type Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n";
import type { JobListItem } from "@/lib/jobs";

export function formatDate(value: string | null | undefined, locale: Locale) {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return new Intl.DateTimeFormat(intlLocale[locale], { day: "numeric", month: "short", year: "numeric" }).format(date);
}

export function formatSalary(job: Pick<JobListItem, "salary_min" | "salary_max" | "salary_currency" | "salary_period" | "salary_type">, locale: Locale, dict: Dictionary) {
  if (job.salary_min == null && job.salary_max == null) return null;
  const nf = new Intl.NumberFormat(intlLocale[locale], { maximumFractionDigits: 0 });
  const currency = job.salary_currency ?? "";
  const range =
    job.salary_min != null && job.salary_max != null && job.salary_min !== job.salary_max
      ? `${nf.format(job.salary_min)}–${nf.format(job.salary_max)}`
      : nf.format((job.salary_min ?? job.salary_max)!);
  const period =
    job.salary_period === "year" ? dict.jobs.perYear : job.salary_period === "hour" ? dict.jobs.perHour : dict.jobs.perMonth;
  const type = job.salary_type === "gross" ? dict.jobs.gross : job.salary_type === "net" ? dict.jobs.net : "";
  return [range, currency, type, period].filter(Boolean).join(" ");
}

export function formatDateTime(value: string | null | undefined, locale: Locale) {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return new Intl.DateTimeFormat(intlLocale[locale], {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Europe/Belgrade",
  }).format(date);
}
