import Link from "next/link";
import type { Dictionary } from "@/i18n";
import type { Locale } from "@/i18n/config";
import type { JobListItem } from "@/lib/jobs";
import { formatDate, formatSalary } from "@/lib/format";

export function JobCard({ job, locale, dict }: { job: JobListItem; locale: Locale; dict: Dictionary }) {
  const salary = formatSalary(job, locale, dict);
  const posted = formatDate(job.posted_at ?? job.first_seen_at, locale);
  const place = [
    job.cities.join(", "),
    job.work_mode ? dict.workMode[job.work_mode] : null,
  ].filter(Boolean).join(" · ");

  return (
    <article className="rounded-lg border border-slate-200 bg-white p-4 transition hover:border-indigo-300 hover:shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="text-base font-semibold text-slate-900">
            <Link href={`/${locale}/jobs/${job.slug}`} className="hover:text-indigo-700">
              {job.title}
            </Link>
          </h3>
          <p className="text-sm text-slate-600">{job.company_name}</p>
        </div>
        {job.seniority !== "unknown" && (
          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700">
            {dict.seniority[job.seniority]}
          </span>
        )}
      </div>
      {job.summary && <p className="mt-2 line-clamp-2 text-sm text-slate-600">{job.summary}</p>}
      <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
        {place && <span>{place}</span>}
        {job.remote_abroad && <span className="text-emerald-700">{dict.jobs.remoteAbroad}</span>}
        {salary && <span className="font-medium text-slate-700">{salary}</span>}
        {posted && <span>{posted}</span>}
      </div>
      {job.technologies.length > 0 && (
        <ul className="mt-3 flex flex-wrap gap-1.5">
          {job.technologies.slice(0, 8).map((tech) => (
            <li key={tech} className="rounded bg-indigo-50 px-1.5 py-0.5 text-xs text-indigo-700">
              {tech}
            </li>
          ))}
        </ul>
      )}
    </article>
  );
}
