import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Locale } from "@/i18n/config";
import { embed } from "@/lib/ai/client";
import { scoreMatch, type MatchOutput } from "@/lib/ai/match";
import { previewMatch, type BatchPreview } from "@/lib/ai/previews";
import type { TaskReporter } from "@/lib/ai/reporter";
import type { Database, Json } from "@/lib/database.types";
import { ResumeData } from "@/lib/resume/schema";
import { loadTarget, targetEmbeddingText, targetLine, type Target } from "@/lib/target";
import { isCandidate, resumeEmbeddingText, type MatchPreferences } from "./rules";

/**
 * Matching a CV with jobs: pgvector picks the most similar active jobs, rules drop the ones the person
 * can't take, and the AI scores the rest (0-100 with an explanation). Scores are stored in `matches`;
 * editing a CV deletes its matches, so a stored match is always for the current CV.
 * The desired position (lib/target.ts) is part of the CV's vector and sets the level; without a CV,
 * jobs are ranked by similarity to the position alone (no AI score).
 */

type Db = SupabaseClient<Database>;
export type MatchExplanation = Omit<MatchOutput, "score"> & { locale: Locale };

// Everything a job card shows (JobListItem) plus what the AI scores against
const MATCH_JOB_COLUMNS =
  "id, slug, title, company_name, category, seniority, technologies, cities, work_mode, remote_abroad, summary, " +
  "requirements, nice_to_have, responsibilities, first_seen_at, salary_min, salary_max, salary_currency, " +
  "salary_period, salary_type, posted_at, valid_through, language";
type MatchJobRow = Pick<
  Database["public"]["Tables"]["jobs"]["Row"],
  | "id" | "slug" | "title" | "company_name" | "category" | "seniority" | "technologies" | "cities" | "work_mode"
  | "remote_abroad" | "summary" | "requirements" | "nice_to_have" | "responsibilities" | "first_seen_at"
  | "salary_min" | "salary_max" | "salary_currency" | "salary_period" | "salary_type" | "posted_at" | "valid_through"
  | "language"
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

/** The CV's vector, made on first use. Changing the desired position clears it (settings action). */
async function ensureEmbedding(db: Db, resume: MatchResume, target: Target | null): Promise<string | null> {
  if (resume.embedding) return resume.embedding;
  const parsed = ResumeData.safeParse(resume.data);
  if (!parsed.success) return null;
  const vector = await embed(resumeEmbeddingText(parsed.data, resume.role_category, resume.seniority, targetLine(target)));
  await db.from("resumes").update({ embedding: vector }).eq("id", resume.id);
  return vector;
}

export async function userPreferences(db: Db, userId: string): Promise<MatchPreferences> {
  const { data } = await db
    .from("profiles")
    .select("preferred_cities, preferred_work_modes, open_to_remote_abroad")
    .eq("id", userId)
    .maybeSingle();
  return {
    cities: data?.preferred_cities ?? [],
    workModes: data?.preferred_work_modes ?? [],
    remoteAbroad: data?.open_to_remote_abroad ?? true,
  };
}

/** The most similar jobs the person could take, best first. */
export async function candidateJobs(db: Db, resume: MatchResume, { limit }: { limit: number }): Promise<ScoredCandidate[]> {
  const target = await loadTarget(db, resume.user_id);
  const vector = await ensureEmbedding(db, resume, target);
  if (!vector) return [];
  return similarJobs(db, resume.user_id, vector, target?.seniority ?? resume.seniority, limit);
}

/** Jobs for the desired position alone, when there is no CV: ranked by similarity, not scored by the AI. */
export async function targetJobs(db: Db, userId: string, target: Target, limit = 30): Promise<ScoredCandidate[]> {
  const { data: profile } = await db.from("profiles").select("target_embedding").eq("id", userId).single();
  let vector = profile?.target_embedding ?? null;
  if (!vector) {
    vector = await embed(targetEmbeddingText(target));
    await db.from("profiles").update({ target_embedding: vector }).eq("id", userId);
  }
  return similarJobs(db, userId, vector, target.seniority, limit);
}

async function similarJobs(
  db: Db,
  userId: string,
  vector: string,
  seniority: string | null,
  limit: number,
): Promise<ScoredCandidate[]> {
  const prefs = await userPreferences(db, userId);
  const { data: similar, error } = await db.rpc("match_jobs", {
    query_embedding: vector,
    match_count: limit * 4,
    filter_cities: prefs.cities.length ? prefs.cities : undefined,
    filter_include_remote: true,
  });
  if (error) throw new Error(`match_jobs failed: ${error.message}`);
  if (!similar?.length) return [];

  const { data: jobs } = await db
    .from("jobs")
    .select(MATCH_JOB_COLUMNS)
    .in("id", similar.map((row) => row.job_id))
    .overrideTypes<MatchJobRow[], { merge: false }>();
  const byId = new Map((jobs ?? []).map((job) => [job.id, job]));
  return similar
    .map((row) => ({ ...byId.get(row.job_id)!, similarity: row.similarity }))
    .filter((job) => job.id && isCandidate(job, seniority, prefs))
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

/**
 * Scores the jobs that have no stored match for this CV yet. Returns how many were scored.
 * With a reporter, progress follows the jobs scored (or, for a single job, its answer as it streams).
 */
export async function scoreCandidates(
  db: Db,
  resume: MatchResume,
  jobs: ScoredCandidate[],
  locale: Locale,
  reporter?: TaskReporter,
): Promise<number> {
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

  const preview: BatchPreview = { total: fresh.length, items: [] };
  const single = fresh.length === 1;
  const scored = await mapLimit(fresh, 4, async (job) => {
    const result = await scoreMatch(job, cvText, locale, single ? reporter?.ai(previewMatch) : undefined);
    if (reporter && !single) {
      preview.items.push({ title: job.title, company: job.company_name, score: result.score });
      reporter.fraction(preview.items.length / preview.total);
      reporter.partial(preview);
    }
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
export async function refreshMatches(db: Db, userId: string, locale: Locale, maxNew = 10, reporter?: TaskReporter) {
  const resume = await primaryResume(db, userId);
  if (!resume) return { resumeId: null, scored: 0 };
  reporter?.step("search");
  const candidates = await candidateJobs(db, resume, { limit: 30 });
  const { data: existing } = await db.from("matches").select("job_id").eq("resume_id", resume.id);
  const known = new Set((existing ?? []).map((row) => row.job_id));
  reporter?.step("score");
  const fresh = candidates.filter((job) => !known.has(job.id)).slice(0, maxNew);
  const scored = await scoreCandidates(db, resume, fresh, locale, reporter);
  return { resumeId: resume.id, scored };
}

/** Scores one job for the user's primary CV (job page). Returns how many were scored (0 or 1). */
export async function matchOneJob(db: Db, userId: string, jobId: string, locale: Locale, reporter?: TaskReporter) {
  const resume = await primaryResume(db, userId);
  if (!resume) return 0;
  reporter?.step("prepare");
  const vector = await ensureEmbedding(db, resume, await loadTarget(db, userId));
  const { data: job } = await db
    .from("jobs")
    .select(MATCH_JOB_COLUMNS)
    .eq("id", jobId)
    .single()
    .overrideTypes<MatchJobRow, { merge: false }>();
  if (!job || !vector) return 0;
  reporter?.step("score");
  return scoreCandidates(db, { ...resume, embedding: vector }, [{ ...job, similarity: null }], locale, reporter);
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
