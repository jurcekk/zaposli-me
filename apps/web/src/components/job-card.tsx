import Link from "next/link";
import {
  Banknote,
  Bot,
  Building2,
  Calendar,
  ChartColumn,
  Cloud,
  CodeXml,
  Cpu,
  FlaskConical,
  Gamepad2,
  Globe,
  House,
  Layers,
  MapPin,
  Monitor,
  PenTool,
  Server,
  ShieldCheck,
  Shuffle,
  Smartphone,
  SquareKanban,
  type LucideIcon,
} from "lucide-react";
import type { Dictionary } from "@/i18n";
import type { Locale } from "@/i18n/config";
import type { JobListItem } from "@/lib/jobs";
import { formatDate, formatSalary } from "@/lib/format";

export const CATEGORY_ICONS: Record<string, LucideIcon> = {
  frontend: Monitor,
  backend: Server,
  fullstack: Layers,
  mobile: Smartphone,
  devops_cloud: Cloud,
  data: ChartColumn,
  ml_ai: Bot,
  qa: FlaskConical,
  security: ShieldCheck,
  embedded: Cpu,
  game_dev: Gamepad2,
  product_project: SquareKanban,
  design_ux: PenTool,
  other_tech: CodeXml,
};

export const WORK_MODE_ICONS: Record<string, LucideIcon> = { remote: House, hybrid: Shuffle, onsite: Building2 };

/** A job in a list: title, company, place, level, salary and technologies, as the posting states them. */
export function JobCard({ job, locale, dict }: { job: JobListItem; locale: Locale; dict: Dictionary }) {
  const salary = formatSalary(job, locale, dict);
  const posted = formatDate(job.posted_at ?? job.first_seen_at, locale);
  const CategoryIcon = CATEGORY_ICONS[job.category] ?? CodeXml;
  const ModeIcon = job.work_mode ? (WORK_MODE_ICONS[job.work_mode] ?? Building2) : null;

  return (
    <article className="card group relative flex h-full flex-col gap-3 p-4 transition-colors hover:border-line-strong hover:bg-raised">
      <div className="flex items-start gap-3">
        <span aria-hidden className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-white/[0.04] text-fg-muted ring-1 ring-inset ring-line">
          <CategoryIcon className="size-[1.125rem]" strokeWidth={1.75} />
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="font-medium leading-snug text-fg">
            {/* The whole card is the link */}
            <Link
              href={`/${locale}/jobs/${job.slug}`}
              className="after:absolute after:inset-0 after:rounded-xl focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-brand-400 group-hover:text-brand-300"
            >
              {job.title}
            </Link>
          </h3>
          <p className="truncate text-sm text-fg-muted">{job.company_name}</p>
        </div>
      </div>

      <div className="flex flex-wrap gap-1.5">
        {job.seniority !== "unknown" && <span className="chip text-fg">{dict.seniority[job.seniority]}</span>}
        {job.cities.length > 0 && (
          <span className="chip">
            <MapPin aria-hidden />
            {job.cities.slice(0, 3).join(", ")}
          </span>
        )}
        {job.work_mode && ModeIcon && (
          <span className="chip">
            <ModeIcon aria-hidden />
            {dict.workMode[job.work_mode]}
          </span>
        )}
        {job.remote_abroad && (
          <span className="chip tone-brand">
            <Globe aria-hidden />
            {dict.jobs.remoteAbroad}
          </span>
        )}
        {salary && (
          <span className="chip tone-success">
            <Banknote aria-hidden />
            {salary}
          </span>
        )}
      </div>

      {job.technologies.length > 0 && (
        <ul className="flex flex-wrap gap-1">
          {job.technologies.slice(0, 8).map((tech) => (
            <li key={tech} className="rounded px-1.5 py-0.5 font-mono text-[0.6875rem] text-fg-subtle ring-1 ring-inset ring-line">
              {tech}
            </li>
          ))}
        </ul>
      )}
      {posted && (
        <p className="mt-auto flex items-center gap-1.5 text-xs text-fg-subtle">
          <Calendar aria-hidden className="size-3.5" />
          {posted}
        </p>
      )}
    </article>
  );
}
