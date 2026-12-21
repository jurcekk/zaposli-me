import "server-only";
import type { Locale } from "@/i18n/config";
import { MODELS } from "@/lib/ai/client";
import { previewParsed, previewReview } from "@/lib/ai/previews";
import type { TaskReporter } from "@/lib/ai/reporter";
import { clampScore, parseResume, reviewResume, type ReviewOutput } from "@/lib/ai/resume";
import { getDb } from "@/lib/db";
import type { JobCategory, ResumeReviewRow, ResumeRow } from "@/lib/db/types";
import { VISIBLE_JOB } from "@/lib/jobs";
import { recordUsage } from "@/lib/usage";
import {
  overallScore,
  REVIEW_CATEGORIES,
  runChecks,
  scoreCaps,
  type CheckResult,
  type FileFacts,
  type ReviewCategory,
} from "./checks";
import { extractResumeFile } from "./extract";
import { ResumeData } from "./schema";
import { readUpload } from "./uploads";

const MIN_MARKET_JOBS = 8; // below this, compare with all IT jobs instead of one field

export type { ResumeRow } from "@/lib/db/types";
export type ReviewRow = ResumeReviewRow;
export type StoredSuggestion = ReviewOutput["suggestions"][number];
export type StoredCategory = { key: ReviewCategory; score: number; summary: string };

/**
 * Reads an uploaded file (lib/resume/uploads.ts), parses it with AI and saves it as a CV. Returns the new CV's id.
 * Without a title from the person, the CV's headline names it.
 */
export async function createResumeFromUpload(upload: string, title: string | null, reporter?: TaskReporter): Promise<string> {
  reporter?.step("read");
  const { text, facts } = await extractResumeFile(await readUpload(upload));
  reporter?.step("parse");
  const parsed = await parseResume(text, reporter?.ai(previewParsed));

  const db = await getDb();
  const { count } = db.get<{ count: number }>("select count(*) as count from resumes")!;
  const row = db.insert("resumes", {
    title: title || (parsed.data.basics.headline ?? parsed.data.basics.name),
    source: facts.isLinkedInExport ? "linkedin" : "upload",
    file_path: upload,
    file_type: facts.kind,
    language: parsed.language,
    raw_text: text,
    data: parsed.data,
    role_category: parsed.role_category,
    seniority: parsed.seniority,
    file_facts: facts,
    is_primary: count === 0,
  });
  return row.id;
}

/** The technologies jobs in the CV's field ask for most (all IT jobs when the field has too few). */
export async function marketTechnologies(category: JobCategory | null) {
  const db = await getDb();
  const countJobs = (cat: JobCategory | null) =>
    db.get<{ count: number }>(`select count(*) as count from jobs where ${VISIBLE_JOB} and (? is null or category = ?)`, cat, cat)!.count;
  let scope = category;
  let jobs = countJobs(scope);
  if (jobs < MIN_MARKET_JOBS && scope) {
    scope = null;
    jobs = countJobs(null);
  }
  const technologies = db.all<{ technology: string; jobs: number }>(
    `select t.value as technology, count(*) as jobs
     from jobs, json_each(jobs.technologies) as t
     where ${VISIBLE_JOB} and (? is null or category = ?)
     group by t.value
     order by jobs desc, t.value
     limit 25`,
    scope,
    scope,
  );
  return { scope, jobs, technologies };
}

/** Runs checks and the AI review for one of the user's CVs and stores the result. Returns the review id and overall score. */
export async function createReview(resumeId: string, locale: Locale, reporter?: TaskReporter): Promise<{ id: string; overall: number }> {
  reporter?.step("review");
  const db = await getDb();
  const resume = db.get<ResumeRow>("select * from resumes where id = ?", resumeId);
  if (!resume) throw new Error(`No CV with id ${resumeId}`);

  const data = ResumeData.parse(resume.data);
  const seniority = resume.seniority ?? "unknown";
  const checks = runChecks(resume.raw_text ?? "", resume.file_facts as unknown as FileFacts, data, seniority);
  const market = await marketTechnologies(resume.role_category);
  const caps = scoreCaps(checks);

  const review = await reviewResume({
    text: resume.raw_text ?? "",
    cvLanguage: resume.language === "sr" ? "sr" : "en",
    roleCategory: market.scope ?? resume.role_category ?? "IT",
    seniority,
    checks,
    market: market.technologies,
    marketJobs: market.jobs,
    locale,
  }, reporter?.ai((partial) => previewReview(partial, caps)));

  reporter?.step("save");
  const scores = Object.fromEntries(
    REVIEW_CATEGORIES.map((key) => [key, clampScore(review.scores[key].score, caps[key])]),
  ) as Record<ReviewCategory, number>;
  const categories: StoredCategory[] = REVIEW_CATEGORIES.map((key) => ({
    key,
    score: scores[key],
    summary: review.scores[key].assessment,
  }));
  const priority = { high: 0, medium: 1, low: 2 };
  const suggestions = review.suggestions
    // A "rewrite" identical to the original shows nothing new
    .map((s) => (s.after && s.before && s.after.trim() === s.before.trim() ? { ...s, after: null } : s))
    .sort((a, b) => priority[a.priority] - priority[b.priority]);

  const saved = db.insert<{ id: string; overall: number }>(
    "resume_reviews",
    {
      resume_id: resume.id,
      overall: overallScore(scores),
      categories,
      suggestions,
      strengths: review.strengths,
      checks,
      model: MODELS.smart,
      locale,
    },
    "id, overall",
  );
  await recordUsage("review");
  return { id: saved.id, overall: saved.overall };
}

export function readReview(row: ReviewRow) {
  return {
    ...row,
    overall: Number(row.overall),
    categories: row.categories as unknown as StoredCategory[],
    suggestions: row.suggestions as unknown as StoredSuggestion[],
    strengths: row.strengths as unknown as string[],
    checks: row.checks as unknown as CheckResult[],
  };
}
export type Review = ReturnType<typeof readReview>;
