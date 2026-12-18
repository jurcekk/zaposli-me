import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { CATEGORIES, CITIES, SENIORITIES, type JobCategory, type Seniority } from "@/lib/jobs";
import { createPublicClient } from "@/lib/supabase/public";

/** Salary insights from postings that state a salary (aggregates of at least 5 postings only). */

export type SalaryType = "net" | "gross" | "unknown";
export type SalaryRange = { type: SalaryType; sampleSize: number; p25: number; median: number; p75: number };
export type SalaryFilters = { category?: JobCategory; seniority?: Seniority; city?: string };

const SALARY_CITIES = [...CITIES, "Remote"] as const;

export function parseSalaryFilters(params: Record<string, string | string[] | undefined>): SalaryFilters {
  const one = (key: string) => (typeof params[key] === "string" ? (params[key] as string) : undefined);
  const pick = <T extends string>(value: string | undefined, allowed: readonly T[]) => (allowed.includes(value as T) ? (value as T) : undefined);
  return {
    category: pick(one("category"), CATEGORIES),
    seniority: pick(one("seniority"), SENIORITIES),
    city: pick(one("city"), SALARY_CITIES),
  };
}

export { SALARY_CITIES };

export async function salaryRanges(filters: SalaryFilters): Promise<SalaryRange[]> {
  "use cache";
  cacheLife("hours");
  cacheTag("jobs");
  const { data, error } = await createPublicClient().rpc("salary_stats", {
    p_category: filters.category,
    p_seniority: filters.seniority,
    p_city: filters.city,
  });
  if (error) throw new Error(`salary_stats failed: ${error.message}`);
  const order: SalaryType[] = ["net", "gross", "unknown"];
  return (data ?? [])
    .map((row) => ({ type: row.salary_type as SalaryType, sampleSize: row.sample_size, p25: row.p25, median: row.median, p75: row.p75 }))
    .sort((a, b) => order.indexOf(a.type) - order.indexOf(b.type));
}

export async function salaryOverview() {
  "use cache";
  cacheLife("hours");
  cacheTag("jobs");
  const supabase = createPublicClient();
  const [{ data: rows }, { data: count }] = await Promise.all([supabase.rpc("salary_overview"), supabase.rpc("salary_sample_count")]);
  return { rows: rows ?? [], sampleCount: count ?? 0 };
}
