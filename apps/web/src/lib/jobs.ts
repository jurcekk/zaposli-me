import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { getDb } from "@/lib/db";
import type { JobCategory, JobLinkRow, JobRow, Seniority, WorkMode } from "@/lib/db/types";

export type { JobCategory, Seniority, WorkMode } from "@/lib/db/types";
export type Job = Omit<JobRow, "embedding" | "search_text">;
export type JobLink = JobLinkRow;

/** Jobs the app shows: still open and not hidden. */
export const VISIBLE_JOB = "is_active = 1 and is_hidden = 0";

export const CATEGORIES = [
  "frontend", "backend", "fullstack", "mobile", "devops_cloud", "data", "ml_ai",
  "qa", "security", "embedded", "game_dev", "product_project", "design_ux", "other_tech",
] as const satisfies readonly JobCategory[];
export const SENIORITIES = ["intern", "junior", "mid", "senior", "lead"] as const satisfies readonly Seniority[];
export const WORK_MODES = ["onsite", "hybrid", "remote"] as const satisfies readonly WorkMode[];
export const CITIES = [
  "Beograd", "Novi Sad", "Niš", "Kragujevac", "Subotica", "Čačak", "Kraljevo", "Zrenjanin", "Pančevo",
] as const;

export const PAGE_SIZE = 20;

export type JobFilters = {
  q?: string;
  city?: string;
  mode?: WorkMode;
  seniority?: Seniority;
  category?: JobCategory;
  abroad?: boolean;
  page: number;
};

export type JobListItem = Pick<
  Job,
  | "id" | "slug" | "title" | "company_name" | "category" | "seniority" | "technologies" | "cities"
  | "work_mode" | "remote_abroad" | "salary_min" | "salary_max" | "salary_currency" | "salary_period"
  | "salary_type" | "posted_at" | "valid_through" | "first_seen_at" | "summary" | "language"
>;

const LIST_COLUMNS =
  "id, slug, title, company_name, category, seniority, technologies, cities, work_mode, remote_abroad, " +
  "salary_min, salary_max, salary_currency, salary_period, salary_type, posted_at, valid_through, " +
  "first_seen_at, summary, language";

function pick<T extends string>(value: string | undefined, allowed: readonly T[]): T | undefined {
  return allowed.includes(value as T) ? (value as T) : undefined;
}

/** Filters from URL query parameters (unknown values are ignored). */
export function parseFilters(params: Record<string, string | string[] | undefined>): JobFilters {
  const get = (key: string) => {
    const v = params[key];
    return (Array.isArray(v) ? v[0] : v)?.trim() || undefined;
  };
  const page = Math.max(1, Math.min(500, Number.parseInt(get("page") ?? "1", 10) || 1));
  return {
    q: get("q")?.slice(0, 80),
    city: pick(get("city"), CITIES),
    mode: pick(get("mode"), WORK_MODES),
    seniority: pick(get("level"), SENIORITIES),
    category: pick(get("category"), CATEGORIES),
    abroad: get("abroad") === "1" || undefined,
    page,
  };
}

export function filtersToSearchParams(filters: Partial<JobFilters>): URLSearchParams {
  const sp = new URLSearchParams();
  if (filters.q) sp.set("q", filters.q);
  if (filters.city) sp.set("city", filters.city);
  if (filters.mode) sp.set("mode", filters.mode);
  if (filters.seniority) sp.set("level", filters.seniority);
  if (filters.category) sp.set("category", filters.category);
  if (filters.abroad) sp.set("abroad", "1");
  if (filters.page && filters.page > 1) sp.set("page", String(filters.page));
  return sp;
}

/** Query words in the search_text column's form: lowercase, no diacritics, no LIKE wildcards. */
export function searchTerms(q: string): string[] {
  return q
    .toLowerCase()
    .replace(/đ/g, "d")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[%_\\,()*:"']/g, " ")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 6);
}

// Words that are the start of other, unrelated words ("scala" in "scalable")
const WHOLE_WORDS = new Set(["scala"]);

/**
 * Regex for one search word in search_text: it must start a word ("rust" not in "trust"), and short
 * words must be whole ("java" not in "javascript", "ai" not in "mail"). Longer words match as prefixes.
 */
export function searchPattern(term: string): string {
  const escaped = term.replace(/[.*+?^${}()|[\]\\#]/g, "\\$&");
  const whole = term.length <= 4 || WHOLE_WORDS.has(term);
  return `(^|[^a-z0-9])${escaped}${whole ? "([^a-z0-9]|$)" : ""}`;
}

// Every column but the vector and the search text
const JOB_COLUMNS =
  "id, slug, title, company_id, company_name, category, seniority, technologies, cities, work_mode, remote_abroad, " +
  "salary_min, salary_max, salary_currency, salary_period, salary_type, language, summary, requirements, nice_to_have, " +
  "responsibilities, benefits, posted_at, valid_through, first_seen_at, last_seen_at, is_active, is_hidden, missed_runs, " +
  "fingerprint, created_at, updated_at";

export async function listJobs(filters: JobFilters): Promise<{ jobs: JobListItem[]; total: number }> {
  "use cache";
  cacheLife("minutes");
  cacheTag("jobs");

  const where = [VISIBLE_JOB];
  const params: unknown[] = [];
  // Every word must appear in the title, company, technologies or summary
  // (like narrows cheaply; the regex checks word boundaries)
  for (const term of searchTerms(filters.q ?? "")) {
    where.push("search_text like ? and search_text regexp ?");
    params.push(`%${term}%`, searchPattern(term));
  }
  if (filters.city) {
    where.push("exists (select 1 from json_each(jobs.cities) where value = ?)");
    params.push(filters.city);
  }
  if (filters.mode) {
    where.push("work_mode = ?");
    params.push(filters.mode);
  }
  if (filters.seniority) {
    where.push("seniority = ?");
    params.push(filters.seniority);
  }
  if (filters.category) {
    where.push("category = ?");
    params.push(filters.category);
  }
  if (filters.abroad) where.push("remote_abroad = 1");

  const db = await getDb();
  const clause = where.join(" and ");
  const { total } = db.get<{ total: number }>(`select count(*) as total from jobs where ${clause}`, ...params)!;
  const jobs = db.all<JobListItem>(
    `select ${LIST_COLUMNS} from jobs where ${clause}
     order by posted_at desc nulls last, first_seen_at desc limit ? offset ?`,
    ...params,
    PAGE_SIZE,
    (filters.page - 1) * PAGE_SIZE,
  );
  return { jobs, total };
}

export async function getJob(slug: string): Promise<(Job & { job_links: JobLink[] }) | null> {
  "use cache";
  cacheLife("minutes");
  cacheTag("jobs", `job:${slug}`);

  const db = await getDb();
  const job = db.get<Job>(`select ${JOB_COLUMNS} from jobs where slug = ? and ${VISIBLE_JOB}`, slug);
  if (!job) return null;
  const links = db.all<JobLink>("select * from job_links where job_id = ? order by first_seen_at", job.id);
  return { ...job, job_links: links };
}

export type JobPostingText = { source: string; url: string; content: string; is_markdown: boolean; fetched_at: string };

/** The posting's full text as the crawler fetched it (the newest copy, Markdown preferred), or null. */
export async function getJobPosting(jobId: string): Promise<JobPostingText | null> {
  const db = await getDb();
  const row = db.get<Omit<JobPostingText, "is_markdown"> & { is_markdown: number }>(
    `select r.source, r.url, coalesce(nullif(r.content_markdown, ''), r.content_text) as content,
            coalesce(r.content_markdown, '') <> '' as is_markdown, r.fetched_at
     from raw_postings r join jobs j on j.id = r.job_id
     where r.job_id = ? and j.is_hidden = 0 and coalesce(nullif(r.content_markdown, ''), r.content_text) is not null
     order by is_markdown desc, r.fetched_at desc
     limit 1`,
    jobId,
  );
  return row ? { ...row, is_markdown: row.is_markdown === 1 } : null;
}
