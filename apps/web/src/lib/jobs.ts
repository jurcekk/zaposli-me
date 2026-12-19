import "server-only";
import { cacheLife, cacheTag, io } from "next/cache";
import { createPublicClient } from "@/lib/supabase/public";
import { createClient } from "@/lib/supabase/server";
import type { Database } from "@/lib/database.types";

export type Job = Database["public"]["Tables"]["jobs"]["Row"];
export type JobLink = Database["public"]["Tables"]["job_links"]["Row"];
export type JobCategory = Database["public"]["Enums"]["job_category"];
export type Seniority = Database["public"]["Enums"]["seniority"];
export type WorkMode = Database["public"]["Enums"]["work_mode"];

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

export async function listJobs(filters: JobFilters): Promise<{ jobs: JobListItem[]; total: number }> {
  "use cache";
  cacheLife("minutes");
  cacheTag("jobs");

  const supabase = createPublicClient();
  let query = supabase
    .from("jobs")
    .select(LIST_COLUMNS, { count: "exact" })
    .order("posted_at", { ascending: false, nullsFirst: false })
    .order("first_seen_at", { ascending: false });

  // Every word must appear in the title, company, technologies or summary
  // (like narrows with the trigram index; the regex checks word boundaries)
  for (const term of searchTerms(filters.q ?? "")) {
    query = query.like("search_text", `%${term}%`).filter("search_text", "match", searchPattern(term));
  }
  if (filters.city) query = query.contains("cities", [filters.city]);
  if (filters.mode) query = query.eq("work_mode", filters.mode);
  if (filters.seniority) query = query.eq("seniority", filters.seniority);
  if (filters.category) query = query.eq("category", filters.category);
  if (filters.abroad) query = query.eq("remote_abroad", true);

  const from = (filters.page - 1) * PAGE_SIZE;
  const { data, count, error } = await query.range(from, from + PAGE_SIZE - 1);
  if (error) throw new Error(`Failed to load jobs: ${error.message}`);
  return { jobs: (data ?? []) as unknown as JobListItem[], total: count ?? 0 };
}

export async function getJob(slug: string): Promise<(Job & { job_links: JobLink[] }) | null> {
  "use cache";
  cacheLife("minutes");
  cacheTag("jobs", `job:${slug}`);

  const supabase = createPublicClient();
  const { data, error } = await supabase
    .from("jobs")
    .select("*, job_links(*)")
    .eq("slug", slug)
    .maybeSingle();
  if (error) throw new Error(`Failed to load job: ${error.message}`);
  return data as (Job & { job_links: JobLink[] }) | null;
}

export type JobPostingText = { source: string; url: string; content: string; is_markdown: boolean; fetched_at: string };

/**
 * The posting's full text as the crawler fetched it (the newest copy, Markdown preferred), or null.
 * Read through the signed-in client: full copies are not public.
 */
export async function getJobPosting(jobId: string): Promise<JobPostingText | null> {
  await io(); // the Supabase client reads the clock: keep it out of prerendering (see getCurrentUser)
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("job_posting", { p_job_id: jobId });
  if (error) {
    console.error("Failed to load the posting text", error.message);
    return null;
  }
  return data?.[0] ?? null;
}
