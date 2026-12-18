import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";
import { primaryResume } from "@/lib/matching/service";

type Db = SupabaseClient<Database>;

/**
 * Adds a job from our listings to the tracker, linked to the newest CV version and letter made for it.
 * Returns the card id (the existing one if the job is already tracked), or null for an unknown job.
 */
export async function trackJobFor(db: Db, userId: string, jobId: string): Promise<{ id: string; created: boolean } | null> {
  const { data: existing } = await db.from("applications").select("id").eq("user_id", userId).eq("job_id", jobId).maybeSingle();
  if (existing) return { id: existing.id, created: false };
  const { data: job } = await db.from("jobs").select("id, title, company_name, job_links(url)").eq("id", jobId).maybeSingle();
  if (!job) return null;

  const resume = await primaryResume(db, userId);
  const [{ data: version }, { data: letter }] = await Promise.all([
    resume
      ? db.from("resume_versions").select("id").eq("resume_id", resume.id).eq("job_id", jobId).order("created_at", { ascending: false }).limit(1).maybeSingle()
      : Promise.resolve({ data: null }),
    db.from("cover_letters").select("id").eq("user_id", userId).eq("job_id", jobId).order("created_at", { ascending: false }).limit(1).maybeSingle(),
  ]);
  const { data, error } = await db
    .from("applications")
    .insert({
      user_id: userId,
      job_id: job.id,
      title: job.title,
      company_name: job.company_name,
      url: job.job_links[0]?.url ?? null,
      resume_version_id: version?.id ?? null,
      cover_letter_id: letter?.id ?? null,
    })
    .select("id")
    .single();
  if (error) {
    // A concurrent add hit the unique index: the card exists now
    if (error.code === "23505") {
      const { data: row } = await db.from("applications").select("id").eq("user_id", userId).eq("job_id", jobId).single();
      return row ? { id: row.id, created: false } : null;
    }
    throw new Error(`Failed to add the application: ${error.message}`);
  }
  return { id: data.id, created: true };
}
