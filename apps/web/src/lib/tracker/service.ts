import "server-only";
import { getDb } from "@/lib/db";
import { VISIBLE_JOB } from "@/lib/jobs";
import { primaryResume } from "@/lib/matching/service";

/**
 * Adds a job from our listings to the tracker, linked to the newest CV version and letter made for it.
 * Returns the card id (the existing one if the job is already tracked), or null for an unknown job.
 */
export async function trackJobFor(jobId: string): Promise<{ id: string; created: boolean } | null> {
  const resume = await primaryResume();
  const db = await getDb();
  return db.transaction(() => {
    const existing = db.get<{ id: string }>("select id from applications where job_id = ?", jobId);
    if (existing) return { id: existing.id, created: false };
    const job = db.get<{ id: string; title: string; company_name: string; url: string | null }>(
      `select id, title, company_name,
              (select url from job_links where job_id = jobs.id order by first_seen_at limit 1) as url
       from jobs where id = ? and ${VISIBLE_JOB}`,
      jobId,
    );
    if (!job) return null;

    const version = resume
      ? db.get<{ id: string }>(
          "select id from resume_versions where resume_id = ? and job_id = ? order by created_at desc limit 1",
          resume.id,
          jobId,
        )
      : undefined;
    const letter = db.get<{ id: string }>("select id from cover_letters where job_id = ? order by created_at desc limit 1", jobId);
    const card = db.insert("applications", {
      job_id: job.id,
      title: job.title,
      company_name: job.company_name,
      url: job.url,
      resume_version_id: version?.id ?? null,
      cover_letter_id: letter?.id ?? null,
    });
    return { id: card.id, created: true };
  });
}
