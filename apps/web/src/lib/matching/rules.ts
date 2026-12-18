import type { ResumeData } from "@/lib/resume/schema";

/**
 * Pure matching rules: the text a CV is embedded from, and which candidate jobs a person can't take
 * at all (so no AI call is spent on them).
 */

const LEVELS = ["intern", "junior", "mid", "senior", "lead"] as const;

/**
 * Same shape as the crawler's embedding_text() for jobs, so the vectors compare like with like.
 * `lookingFor` is the desired position when the person set one in Settings (lib/target.ts, targetLine).
 */
export function resumeEmbeddingText(
  data: ResumeData,
  category: string | null,
  seniority: string | null,
  lookingFor: string | null = null,
): string {
  const skills = [...data.skills.flatMap((group) => group.items), ...data.projects.flatMap((p) => p.technologies)];
  const recent = data.experience.slice(0, 3);
  return [
    lookingFor ?? "",
    `${data.basics.headline ?? recent[0]?.title ?? ""}`,
    `Category: ${category ?? "unknown"}; seniority: ${seniority ?? "unknown"}`,
    `Technologies: ${[...new Set(skills)].join(", ")}`,
    data.basics.summary ?? "",
    ...recent.map((job) => `${job.title} at ${job.company}: ${job.bullets.slice(0, 5).join("; ")}`),
    ...data.projects.slice(0, 3).map((project) => `${project.name}: ${project.description ?? ""}`),
  ]
    .filter((line) => line.trim())
    .join("\n");
}

/** A person can apply one level up or down; "unknown" on either side doesn't rule anything out. */
export function seniorityFits(cv: string | null, job: string | null): boolean {
  const a = LEVELS.indexOf(cv as (typeof LEVELS)[number]);
  const b = LEVELS.indexOf(job as (typeof LEVELS)[number]);
  if (a < 0 || b < 0) return true;
  return Math.abs(a - b) <= 1 || (a >= 3 && b >= 3);
}

export type MatchPreferences = {
  cities: string[];
  workModes: string[];
  remoteAbroad: boolean;
};

export type CandidateJob = { seniority: string | null; work_mode: string | null; remote_abroad: boolean; cities: string[] };

/**
 * The person's settings. Also applied to stored matches, since settings can change after a
 * job was scored. Unknown work mode or city doesn't rule a job out; remote jobs fit any city.
 */
export function fitsPreferences(job: Omit<CandidateJob, "seniority">, prefs: MatchPreferences): boolean {
  if (job.remote_abroad && !prefs.remoteAbroad) return false;
  if (prefs.workModes.length && job.work_mode && !prefs.workModes.includes(job.work_mode)) return false;
  if (prefs.cities.length && job.cities.length && job.work_mode !== "remote" && !job.cities.some((city) => prefs.cities.includes(city))) {
    return false;
  }
  return true;
}

export function isCandidate(job: CandidateJob, cvSeniority: string | null, prefs: MatchPreferences): boolean {
  return seniorityFits(cvSeniority, job.seniority) && fitsPreferences(job, prefs);
}

export type MatchLevel = "strong" | "good" | "partial" | "weak";

/** Bands of the scoring rubric in lib/ai/match.ts. */
export function matchLevel(score: number): MatchLevel {
  if (score >= 85) return "strong";
  if (score >= 70) return "good";
  if (score >= 50) return "partial";
  return "weak";
}
