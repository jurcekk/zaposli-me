import Link from "next/link";
import type { Dictionary } from "@/i18n";
import type { Locale } from "@/i18n/config";
import type { JobListItem } from "@/lib/jobs";
import { formatDate, formatSalary } from "@/lib/format";

const CATEGORY_ICONS: Record<string, string> = {
  frontend: "🎨", backend: "⚙️", fullstack: "🧩", mobile: "📱", devops_cloud: "☁️", data: "📊", ml_ai: "🤖",
  qa: "🧪", security: "🛡️", embedded: "🔌", game_dev: "🎮", product_project: "🗂️", design_ux: "✏️", other_tech: "💻",
};

/** A job in a list: title, company, place, level, salary and technologies, as the posting states them. */
export function JobCard({ job, locale, dict }: { job: JobListItem; locale: Locale; dict: Dictionary }) {
  const salary = formatSalary(job, locale, dict);
  const posted = formatDate(job.posted_at ?? job.first_seen_at, locale);

  return (
    <article className="card group relative flex h-full flex-col gap-3 p-5 transition-transform hover:-translate-y-0.5 hover:border-brand-300">
      <div className="flex items-start gap-3">
        <span aria-hidden className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-brand-50 text-xl ring-2 ring-brand-100">
          {CATEGORY_ICONS[job.category] ?? "💻"}
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="text-base font-black leading-snug text-slate-800">
            {/* The whole card is the link */}
            <Link href={`/${locale}/jobs/${job.slug}`} className="after:absolute after:inset-0 group-hover:text-brand-700">
              {job.title}
            </Link>
          </h3>
          <p className="truncate text-sm font-bold text-slate-500">{job.company_name}</p>
        </div>
      </div>

      <div className="flex flex-wrap gap-1.5">
        {job.seniority !== "unknown" && <span className="chip bg-violet-100 text-violet-800">{dict.seniority[job.seniority]}</span>}
        {job.cities.length > 0 && <span className="chip bg-slate-100 text-slate-700">📍 {job.cities.slice(0, 3).join(", ")}</span>}
        {job.work_mode && (
          <span className="chip bg-sky-100 text-sky-800">
            {job.work_mode === "remote" ? "🏠" : job.work_mode === "hybrid" ? "🔀" : "🏢"} {dict.workMode[job.work_mode]}
          </span>
        )}
        {job.remote_abroad && <span className="chip bg-emerald-100 text-emerald-800">🌍 {dict.jobs.remoteAbroad}</span>}
        {salary && <span className="chip bg-amber-100 text-amber-900">💰 {salary}</span>}
      </div>

      {job.technologies.length > 0 && (
        <ul className="flex flex-wrap gap-1.5">
          {job.technologies.slice(0, 8).map((tech) => (
            <li key={tech} className="rounded-lg border-2 border-slate-100 px-2 py-0.5 text-xs font-bold text-slate-600">
              {tech}
            </li>
          ))}
        </ul>
      )}
      {posted && <p className="mt-auto text-xs font-semibold text-slate-400">🗓️ {posted}</p>}
    </article>
  );
}
