import "server-only";
import { notFound } from "next/navigation";
import { getCurrentUser, type CurrentUser } from "@/lib/auth";
import type { Database } from "@/lib/database.types";
import { createAdminClient } from "@/lib/supabase/admin";

export type Company = Database["public"]["Tables"]["companies"]["Row"];
export type CompanyStatus = Database["public"]["Enums"]["company_status"];
export type CrawlRun = Database["public"]["Tables"]["crawl_runs"]["Row"];

export const COMPANY_STATUSES = ["suggested", "approved", "excluded"] as const satisfies readonly CompanyStatus[];
export const JOB_SOURCES = ["helloworld", "infostud", "joberty", "jooble", "careers"] as const;
export const ADMIN_PAGE_SIZE = 50;

/** The signed-in admin. Anyone else gets a 404, so the admin area isn't advertised. */
export async function requireAdmin(): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user?.isAdmin) notFound();
  return user;
}

export type CompanyFilters = { status: CompanyStatus; q?: string; page: number };

export function parseCompanyFilters(params: Record<string, string | string[] | undefined>): CompanyFilters {
  const get = (key: string) => {
    const v = params[key];
    return (Array.isArray(v) ? v[0] : v)?.trim() || undefined;
  };
  const status = COMPANY_STATUSES.find((s) => s === get("status")) ?? "suggested";
  const page = Math.max(1, Number.parseInt(get("page") ?? "1", 10) || 1);
  return { status, q: get("q")?.slice(0, 80), page };
}

export type CompanyRow = Company & { jobs: { count: number }[] };

/** Admin data is read with the service client: call requireAdmin() first. */
export async function listCompanies(filters: CompanyFilters) {
  const supabase = createAdminClient();
  let query = supabase
    .from("companies")
    .select("*, jobs(count)", { count: "exact" })
    .eq("status", filters.status)
    .eq("jobs.is_active", true)
    .order("name");
  if (filters.q) query = query.ilike("name", `%${filters.q.replace(/[%_\\]/g, "\\$&")}%`);
  const from = (filters.page - 1) * ADMIN_PAGE_SIZE;
  const { data, count, error } = await query.range(from, from + ADMIN_PAGE_SIZE - 1);
  if (error) throw new Error(`Failed to load companies: ${error.message}`);

  const counts = Object.fromEntries(
    await Promise.all(
      COMPANY_STATUSES.map(async (status) => {
        const res = await supabase.from("companies").select("id", { count: "exact", head: true }).eq("status", status);
        return [status, res.count ?? 0] as const;
      }),
    ),
  ) as Record<CompanyStatus, number>;

  return { companies: (data ?? []) as CompanyRow[], total: count ?? 0, counts };
}

export async function adminOverview() {
  const supabase = createAdminClient();
  const jobsBySource = await Promise.all(
    JOB_SOURCES.map(async (source) => {
      const res = await supabase
        .from("job_links")
        .select("id, jobs!inner(is_active)", { count: "exact", head: true })
        .eq("source", source)
        .eq("jobs.is_active", true);
      return { source, count: res.count ?? 0 };
    }),
  );
  const activeJobs = await supabase.from("jobs").select("id", { count: "exact", head: true }).eq("is_active", true);
  const companies = await Promise.all(
    COMPANY_STATUSES.map(async (status) => {
      const res = await supabase.from("companies").select("id", { count: "exact", head: true }).eq("status", status);
      return { status, count: res.count ?? 0 };
    }),
  );
  const runs = await supabase.from("crawl_runs").select("*").order("started_at", { ascending: false }).limit(20);
  if (runs.error) throw new Error(`Failed to load crawl runs: ${runs.error.message}`);
  return { activeJobs: activeJobs.count ?? 0, jobsBySource, companies, runs: runs.data ?? [] };
}
