import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Locale } from "@/i18n/config";
import { embed } from "@/lib/ai/client";
import { scoreMatch, type MatchOutput } from "@/lib/ai/match";
import type { Database, Json } from "@/lib/database.types";
import { ResumeData } from "@/lib/resume/schema";
import { isCandidate, resumeEmbeddingText, type MatchPreferences } from "./rules";

/**
 * Matching a CV with jobs: pgvector picks the most similar active jobs, rules drop the ones the person
 * can't take, and the AI scores the rest (0-100 with an explanation). Scores are stored in `matches`;
 * editing a CV deletes its matches, so a stored match is always for the current CV.
 * Functions take the Supabase client to use: the user's (pages, actions) or the service client (cron).
 */

type Db = SupabaseClient<Database>;
export type MatchExplanation = Omit<MatchOutput, "score"> & { locale: Locale };

const MATCH_JOB_COLUMNS =
  "id, slug, title, company_name, category, seniority, technologies, cities, work_mode, remote_abroad, summary, " +
  "requirements, nice_to_have, responsibilities, first_seen_at";
type MatchJobRow = Pick<
  Database["public"]["Tables"]["jobs"]["Row"],
  | "id" | "slug" | "title" | "company_name" | "category" | "seniority" | "technologies" | "cities" | "work_mode"
  | "remote_abroad" | "summary" | "requirements" | "nice_to_have" | "responsibilities" | "first_seen_at"
>;
export type ScoredCandidate = MatchJobRow & { similarity: number | null }; // null: not from vector search

const RESUME_COLUMNS = "id, user_id, data, raw_text, role_category, seniority, embedding";
type MatchResume = Pick<
  Database["public"]["Tables"]["resumes"]["Row"],
  "id" | "user_id" | "data" | "raw_text" | "role_category" | "seniority" | "embedding"
>;

export async function primaryResume(db: Db, userId: string): Promise<MatchResume | null> {
  const { data } = await db
    .from("resumes")
    .select(RESUME_COLUMNS)
    .eq("user_id", userId)
    .order("is_primary", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  return data;
}

async function ensureEmbedding(db: Db, resume: MatchResume): Promise<string | null> {
  if (resume.embedding) return resume.embedding;
  const parsed = ResumeData.safeParse(resume.data);
  if (!parsed.success) return null;
  const vector = await embed(resumeEmbeddingText(parsed.data, resume.role_category, resume.seniority));
  await db.from("resumes").update({ embedding: vector }).eq("id", resume.id);
  return vector;
}

async function preferences(db: Db, userId: string) {
  const { data } = await db
    .from("profiles")
    .select("preferred_cities, preferred_work_modes, open_to_remote_abroad")
    .eq("id", userId)
    .maybeSingle();
  return {
    cities: data?.preferred_cities ?? [],
    rules: {
      preferred_work_modes: data?.preferred_work_modes ?? [],
      open_to_remote_abroad: data?.open_to_remote_abroad ?? true,
    } satisfies MatchPreferences,
  };
}

/** The most similar jobs the person could take, best first. `since` limits to jobs first seen after it. */
export async function candidateJobs(
  db: Db,
  resume: MatchResume,
  { limit, since }: { limit: number; since?: string },
): Promise<ScoredCandidate[]> {
  const vector = await ensureEmbedding(db, resume);
  if (!vector) return [];
  const prefs = await preferences(db, resume.user_id);
  const { data: similar, error } = await db.rpc("match_jobs", {
    query_embedding: vector,
    match_count: limit * 4,
    filter_cities: prefs.cities.length ? prefs.cities : undefined,
    filter_include_remote: true,
  });
  if (error) throw new Error(`match_jobs failed: ${error.message}`);
  if (!similar?.length) return [];

  let query = db.from("jobs").select(MATCH_JOB_COLUMNS).in("id", similar.map((row) => row.job_id));
  if (since) query = query.gte("first_seen_at", since);
  const { data: jobs } = await query.overrideTypes<MatchJobRow[], { merge: false }>();
  const byId = new Map((jobs ?? []).map((job) => [job.id, job]));
  return similar
    .map((row) => ({ ...byId.get(row.job_id)!, similarity: row.similarity }))
    .filter((job) => job.id && isCandidate(job, resume.seniority, prefs.rules))
    .slice(0, limit);
}

async function mapLimit<T, R>(items: T[], limit: number, run: (item: T) => Promise<R>): Promise<R[]> {
  const results: R[] = [];
  let next = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) {
      const index = next++;
      results[index] = await run(items[index]);
    }
  });
  await Promise.all(workers);
  return results;
}

/** Scores the jobs that have no stored match for this CV yet. Returns how many were scored. */
export async function scoreCandidates(db: Db, resume: MatchResume, jobs: ScoredCandidate[], locale: Locale): Promise<number> {
  if (!jobs.length) return 0;
  const { data: existing } = await db
    .from("matches")
    .select("job_id")
    .eq("resume_id", resume.id)
    .in("job_id", jobs.map((job) => job.id));
  const known = new Set((existing ?? []).map((row) => row.job_id));
  const fresh = jobs.filter((job) => !known.has(job.id));
  const cvText = resume.raw_text ?? "";
  if (!fresh.length || !cvText.trim()) return 0;

  const scored = await mapLimit(fresh, 4, async (job) => {
    const result = await scoreMatch(job, cvText, locale);
    const { score, ...rest } = result;
    const explanation: MatchExplanation = { ...rest, locale };
    return {
      user_id: resume.user_id,
      resume_id: resume.id,
      job_id: job.id,
      score,
      similarity: job.similarity,
      explanation: explanation as unknown as NonNullable<Json>,
    };
  });
  const { error } = await db.from("matches").upsert(scored, { onConflict: "resume_id,job_id" });
  if (error) throw new Error(`Failed to save matches: ${error.message}`);
  return scored.length;
}

/** Finds and scores up to `maxNew` new matches for the user's primary CV. */
export async function refreshMatches(db: Db, userId: string, locale: Locale, maxNew = 10) {
  const resume = await primaryResume(db, userId);
  if (!resume) return { resumeId: null, scored: 0 };
  const candidates = await candidateJobs(db, resume, { limit: 30 });
  const { data: existing } = await db.from("matches").select("job_id").eq("resume_id", resume.id);
  const known = new Set((existing ?? []).map((row) => row.job_id));
  const scored = await scoreCandidates(db, resume, candidates.filter((job) => !known.has(job.id)).slice(0, maxNew), locale);
  return { resumeId: resume.id, scored };
}

/** Scores one job for the user's primary CV (job page). Returns how many were scored (0 or 1). */
export async function matchOneJob(db: Db, userId: string, jobId: string, locale: Locale) {
  const resume = await primaryResume(db, userId);
  if (!resume) return 0;
  const vector = await ensureEmbedding(db, resume);
  const { data: job } = await db
    .from("jobs")
    .select(MATCH_JOB_COLUMNS)
    .eq("id", jobId)
    .single()
    .overrideTypes<MatchJobRow, { merge: false }>();
  if (!job || !vector) return 0;
  return scoreCandidates(db, { ...resume, embedding: vector }, [{ ...job, similarity: null }], locale);
}

export type StoredMatch = {
  job_id: string;
  score: number;
  explanation: MatchExplanation;
  created_at: string;
};

export function readMatch(row: { job_id: string; score: number; explanation: Json; created_at: string }): StoredMatch {
  return { ...row, explanation: row.explanation as unknown as MatchExplanation };
}
