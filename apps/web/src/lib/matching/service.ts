import "server-only";
import type { Locale } from "@/i18n/config";
import { embed } from "@/lib/ai/client";
import { scoreMatch, type MatchOutput } from "@/lib/ai/match";
import { previewMatch, type BatchPreview } from "@/lib/ai/previews";
import type { TaskReporter } from "@/lib/ai/reporter";
import { getDb, type Database } from "@/lib/db";
import type { Json, JobRow, ProfileRow, ResumeRow } from "@/lib/db/types";
import { VISIBLE_JOB } from "@/lib/jobs";
import { ResumeData } from "@/lib/resume/schema";
import { loadTarget, targetEmbeddingText, targetLine, type Target } from "@/lib/target";
import { isCandidate, resumeEmbeddingText, type MatchPreferences } from "./rules";
import { mostSimilar } from "./vectors";

/**
 * Matching a CV with jobs: vector search picks the most similar active jobs, rules drop the ones the
 * person can't take, and the AI scores the rest (0-100 with an explanation). Scores are stored in
 * `matches`; editing a CV deletes its matches, so a stored match is always for the current CV.
 * The desired position (lib/target.ts) is part of the CV's vector and sets the level; without a CV,
 * jobs are ranked by similarity to the position alone (no AI score).
 */

export type MatchExplanation = Omit<MatchOutput, "score"> & { locale: Locale };

// Everything a job card shows (JobListItem) plus what the AI scores against
const MATCH_JOB_COLUMNS =
  "id, slug, title, company_name, category, seniority, technologies, cities, work_mode, remote_abroad, summary, " +
  "requirements, nice_to_have, responsibilities, first_seen_at, salary_min, salary_max, salary_currency, " +
  "salary_period, salary_type, posted_at, valid_through, language";
type MatchJobRow = Pick<
  JobRow,
  | "id" | "slug" | "title" | "company_name" | "category" | "seniority" | "technologies" | "cities" | "work_mode"
  | "remote_abroad" | "summary" | "requirements" | "nice_to_have" | "responsibilities" | "first_seen_at"
  | "salary_min" | "salary_max" | "salary_currency" | "salary_period" | "salary_type" | "posted_at" | "valid_through"
  | "language"
>;
export type ScoredCandidate = MatchJobRow & { similarity: number | null }; // null: not from vector search

const RESUME_COLUMNS = "id, data, raw_text, role_category, seniority, embedding";
type MatchResume = Pick<ResumeRow, "id" | "data" | "raw_text" | "role_category" | "seniority" | "embedding">;

/** The CV matching, tailoring and cover letters use: the one marked primary, else the newest. */
export async function primaryResume(): Promise<MatchResume | null> {
  const db = await getDb();
  return db.get<MatchResume>(`select ${RESUME_COLUMNS} from resumes order by is_primary desc, created_at desc limit 1`) ?? null;
}

/** The CV's vector, made on first use. Changing the desired position clears it (settings action). */
async function ensureEmbedding(db: Database, resume: MatchResume, target: Target | null): Promise<Float32Array | null> {
  if (resume.embedding) return resume.embedding;
  const parsed = ResumeData.safeParse(resume.data);
  if (!parsed.success) return null;
  const vector = await embed(resumeEmbeddingText(parsed.data, resume.role_category, resume.seniority, targetLine(target)));
  db.run("update resumes set embedding = ? where id = ?", vector, resume.id);
  return vector;
}

function readPreferences(db: Database): MatchPreferences {
  const profile = db.get<Pick<ProfileRow, "preferred_cities" | "preferred_work_modes" | "open_to_remote_abroad">>(
    "select preferred_cities, preferred_work_modes, open_to_remote_abroad from profile where id = 1",
  );
  return {
    cities: profile?.preferred_cities ?? [],
    workModes: profile?.preferred_work_modes ?? [],
    remoteAbroad: profile?.open_to_remote_abroad ?? true,
  };
}

export async function userPreferences(): Promise<MatchPreferences> {
  return readPreferences(await getDb());
}

/** The most similar jobs the person could take, best first. */
export async function candidateJobs(resume: MatchResume, { limit }: { limit: number }): Promise<ScoredCandidate[]> {
  const db = await getDb();
  const target = await loadTarget();
  const vector = await ensureEmbedding(db, resume, target);
  if (!vector) return [];
  return similarJobs(db, vector, target?.seniority ?? resume.seniority, limit);
}

/** Jobs for the desired position alone, when there is no CV: ranked by similarity, not scored by the AI. */
export async function targetJobs(target: Target, limit = 30): Promise<ScoredCandidate[]> {
  const db = await getDb();
  let vector = db.get<Pick<ProfileRow, "target_embedding">>("select target_embedding from profile where id = 1")?.target_embedding ?? null;
  if (!vector) {
    vector = await embed(targetEmbeddingText(target));
    db.run("update profile set target_embedding = ? where id = 1", vector);
  }
  return similarJobs(db, vector, target.seniority, limit);
}

function similarJobs(db: Database, vector: Float32Array, seniority: string | null, limit: number): ScoredCandidate[] {
  const prefs = readPreferences(db);
  // Jobs in the person's cities, remote ones, and ones whose city is unknown (careers pages often don't say)
  const vectors = db
    .all<Pick<JobRow, "id" | "cities" | "work_mode"> & { embedding: Float32Array }>(
      `select id, cities, work_mode, embedding from jobs where ${VISIBLE_JOB} and embedding is not null`,
    )
    .filter(
      (job) =>
        !prefs.cities.length ||
        !job.cities.length ||
        job.work_mode === "remote" ||
        job.cities.some((city) => prefs.cities.includes(city)),
    );
  const similar = mostSimilar(vector, vectors, limit * 4);
  if (!similar.length) return [];

  const jobs = db.all<MatchJobRow>(
    `select ${MATCH_JOB_COLUMNS} from jobs where id in (select value from json_each(?))`,
    similar.map((row) => row.id),
  );
  const byId = new Map(jobs.map((job) => [job.id, job]));
  return similar
    .flatMap((row) => {
      const job = byId.get(row.id);
      return job ? [{ ...job, similarity: row.similarity }] : [];
    })
    .filter((job) => isCandidate(job, seniority, prefs))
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
  resume: MatchResume,
  jobs: ScoredCandidate[],
  locale: Locale,
  reporter?: TaskReporter,
): Promise<number> {
  if (!jobs.length) return 0;
  const db = await getDb();
  const known = new Set(
    db
      .all<{ job_id: string }>(
        "select job_id from matches where resume_id = ? and job_id in (select value from json_each(?))",
        resume.id,
        jobs.map((job) => job.id),
      )
      .map((row) => row.job_id),
  );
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
    return { job_id: job.id, score, similarity: job.similarity, explanation };
  });
  db.transaction(() => {
    for (const match of scored) {
      db.run(
        `insert into matches (resume_id, job_id, score, similarity, explanation) values (?, ?, ?, ?, ?)
         on conflict (resume_id, job_id) do update set
           score = excluded.score, similarity = excluded.similarity, explanation = excluded.explanation`,
        resume.id,
        match.job_id,
        match.score,
        match.similarity,
        match.explanation,
      );
    }
  });
  return scored.length;
}

/** Finds and scores up to `maxNew` new matches for the primary CV. */
export async function refreshMatches(locale: Locale, maxNew = 10, reporter?: TaskReporter) {
  const resume = await primaryResume();
  if (!resume) return { resumeId: null, scored: 0 };
  reporter?.step("search");
  const candidates = await candidateJobs(resume, { limit: 30 });
  const db = await getDb();
  const known = new Set(db.all<{ job_id: string }>("select job_id from matches where resume_id = ?", resume.id).map((row) => row.job_id));
  reporter?.step("score");
  const fresh = candidates.filter((job) => !known.has(job.id)).slice(0, maxNew);
  const scored = await scoreCandidates(resume, fresh, locale, reporter);
  return { resumeId: resume.id, scored };
}

/** Scores one job for the primary CV (job page). Returns how many were scored (0 or 1). */
export async function matchOneJob(jobId: string, locale: Locale, reporter?: TaskReporter) {
  const resume = await primaryResume();
  if (!resume) return 0;
  reporter?.step("prepare");
  const db = await getDb();
  const vector = await ensureEmbedding(db, resume, await loadTarget());
  const job = db.get<MatchJobRow>(`select ${MATCH_JOB_COLUMNS} from jobs where id = ? and ${VISIBLE_JOB}`, jobId);
  if (!job || !vector) return 0;
  reporter?.step("score");
  return scoreCandidates({ ...resume, embedding: vector }, [{ ...job, similarity: null }], locale, reporter);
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
