import type { MetadataRoute } from "next";
import { cacheLife } from "next/cache";
import { siteUrl } from "@/lib/email/links";
import { createPublicClient } from "@/lib/supabase/public";

/** Public pages in both languages, and every active job posting. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  "use cache";
  cacheLife("hours");
  const base = siteUrl();
  const page = (path: string, changeFrequency: "daily" | "weekly" | "monthly", priority: number, lastModified?: string) => ({
    url: `${base}/sr${path}`,
    lastModified,
    changeFrequency,
    priority,
    alternates: { languages: { sr: `${base}/sr${path}`, en: `${base}/en${path}` } },
  });
  const { data: jobs } = await createPublicClient()
    .from("jobs")
    .select("slug, last_seen_at")
    .order("first_seen_at", { ascending: false })
    .limit(5000); // RLS: active, visible postings
  return [
    page("", "daily", 1),
    page("/jobs", "daily", 0.9),
    page("/salaries", "weekly", 0.6),
    page("/privacy", "monthly", 0.1),
    page("/terms", "monthly", 0.1),
    ...(jobs ?? []).map((job) => page(`/jobs/${job.slug}`, "weekly", 0.7, job.last_seen_at)),
  ];
}
