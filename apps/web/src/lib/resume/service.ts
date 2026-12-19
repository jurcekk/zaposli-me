import "server-only";
import type { Locale } from "@/i18n/config";
import { MODELS } from "@/lib/ai/client";
import { previewParsed, previewReview } from "@/lib/ai/previews";
import type { TaskReporter } from "@/lib/ai/reporter";
import { clampScore, parseResume, reviewResume, type ReviewOutput } from "@/lib/ai/resume";
import type { CurrentUser } from "@/lib/auth";
import type { Database, Json } from "@/lib/database.types";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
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

export const RESUME_BUCKET = "resumes";

/** Typed values stored in jsonb columns. */
export const json = (value: unknown) => value as NonNullable<Json>;
/** Uploads go to "<user id>/<random uuid>.<pdf|docx>" (the storage policies allow only the user's own folder). */
export const UPLOAD_PATH = /^[0-9a-f-]{36}\/[0-9a-f-]{36}\.(pdf|docx)$/;
const MIN_MARKET_JOBS = 8; // below this, compare with all IT jobs instead of one field

type JobCategory = Database["public"]["Enums"]["job_category"];
export type ResumeRow = Database["public"]["Tables"]["resumes"]["Row"];
export type ReviewRow = Database["public"]["Tables"]["resume_reviews"]["Row"];
export type StoredSuggestion = ReviewOutput["suggestions"][number];
export type StoredCategory = { key: ReviewCategory; score: number; summary: string };

/** Reads an uploaded file, parses it with AI and saves it as a CV. Returns the new CV's id. */
export async function createResumeFromUpload(user: CurrentUser, path: string, reporter?: TaskReporter): Promise<string> {
  reporter?.step("read");
  const supabase = await createClient();
  const { data: file, error: downloadError } = await supabase.storage.from(RESUME_BUCKET).download(path);
  if (downloadError) throw new Error(`Failed to read the uploaded CV: ${downloadError.message}`);

  const { text, facts } = await extractResumeFile(new Uint8Array(await file.arrayBuffer()));
  reporter?.step("parse");
  const parsed = await parseResume(text, reporter?.ai(previewParsed));
  const { count } = await supabase.from("resumes").select("id", { count: "exact", head: true }).eq("user_id", user.id);

  const { data: row, error } = await supabase
    .from("resumes")
    .insert({
      user_id: user.id,
      title: parsed.data.basics.headline ?? parsed.data.basics.name,
      source: facts.isLinkedInExport ? "linkedin" : "upload",
      file_path: path,
      file_type: facts.kind,
      language: parsed.language,
      raw_text: text,
      data: json(parsed.data),
      role_category: parsed.role_category,
      seniority: parsed.seniority,
      file_facts: json(facts),
      is_primary: (count ?? 0) === 0,
    })
    .select("id")
    .single();
  if (error) throw new Error(`Failed to save the CV: ${error.message}`);
  return row.id;
}

export async function marketTechnologies(category: JobCategory | null) {
  const supabase = createAdminClient();
  const countJobs = (cat: JobCategory | null) => {
    let query = supabase.from("jobs").select("id", { count: "exact", head: true }).eq("is_active", true).eq("is_hidden", false);
    if (cat) query = query.eq("category", cat);
    return query.then((res) => res.count ?? 0);
  };
  let scope = category;
  let jobs = await countJobs(scope);
  if (jobs < MIN_MARKET_JOBS && scope) {
    scope = null;
    jobs = await countJobs(null);
  }
  const { data } = await supabase.rpc("top_technologies", { p_category: scope ?? undefined, p_limit: 25 });
  return {
    scope,
    jobs,
    technologies: (data ?? []).map((row) => ({ technology: row.technology, jobs: Number(row.job_count) })),
  };
}

/** Runs checks and the AI review for one of the user's CVs and stores the result. Returns the review id and overall score. */
export async function createReview(
  user: CurrentUser,
  resumeId: string,
  locale: Locale,
  reporter?: TaskReporter,
): Promise<{ id: string; overall: number }> {
  reporter?.step("review");
  const supabase = await createClient();
  const { data: resume, error } = await supabase.from("resumes").select("*").eq("id", resumeId).single();
  if (error) throw new Error(`Failed to load the CV: ${error.message}`);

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

  // Reviews are written by the server only (users can read their own)
  const { data: saved, error: saveError } = await createAdminClient()
    .from("resume_reviews")
    .insert({
      user_id: user.id,
      resume_id: resume.id,
      overall: overallScore(scores),
      categories: json(categories),
      suggestions: json(suggestions),
      strengths: json(review.strengths),
      checks: json(checks),
      model: MODELS.smart,
      locale,
    })
    .select("id, overall")
    .single();
  if (saveError) throw new Error(`Failed to save the review: ${saveError.message}`);
  await recordUsage(user.id, "review");
  return { id: saved.id, overall: Number(saved.overall) };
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
