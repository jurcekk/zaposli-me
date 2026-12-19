import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Locale } from "@/i18n/config";
import { analyzeAts } from "@/lib/ai/ats";
import { previewAts } from "@/lib/ai/previews";
import type { TaskReporter } from "@/lib/ai/reporter";
import type { Database } from "@/lib/database.types";
import { runChecks, type CheckResult, type FileFacts } from "@/lib/resume/checks";
import { json } from "@/lib/resume/service";
import { ResumeData } from "@/lib/resume/schema";
import { resumeText } from "@/lib/tailor/changes";
import { fetchJobText } from "./fetch-job";
import { atsScore, resolveKeywords, type AtsKeyword } from "./keywords";

type Db = SupabaseClient<Database>;

// The format checks an ATS cares about (parsing, contact, structure, dates; a photo can break parsing)
const FORMAT_CHECKS = new Set(["length", "contact", "sections", "experience_dates", "photo"]);

export type AtsResult = { keywords: AtsKeyword[]; tips: string[]; format: CheckResult[] };

export async function runAtsCheck(
  db: Db,
  userId: string,
  input: { resumeId: string; text: string | null; url: string | null },
  locale: Locale,
  reporter?: TaskReporter,
) {
  const { data: resume } = await db
    .from("resumes")
    .select("id, raw_text, data, file_facts, seniority")
    .eq("id", input.resumeId)
    .maybeSingle(); // RLS: only the owner's CV
  const parsed = ResumeData.safeParse(resume?.data);
  if (!resume || !parsed.success) return { error: "no_cv" as const };

  let jobText = input.text?.trim() ?? "";
  let sourceUrl: string | null = null;
  if (!jobText && input.url) {
    reporter?.step("fetch");
    const page = await fetchJobText(input.url);
    jobText = [page.title, page.text].filter(Boolean).join("\n");
    sourceUrl = page.url;
  } else {
    reporter?.skip("fetch");
  }
  if (jobText.length < 200) return { error: "too_short" as const };

  const cvText = resume.raw_text || resumeText(parsed.data);
  reporter?.step("analyze");
  const analysis = await analyzeAts(jobText, cvText, locale, reporter?.ai(previewAts));
  if (!analysis.is_job_posting) return { error: "not_job" as const };
  reporter?.step("save");

  const keywords = resolveKeywords(analysis.keywords, cvText);
  const facts = (resume.file_facts ?? { kind: "builder", pages: null, words: 0, hasPhoto: false, links: [], isLinkedInExport: false }) as FileFacts;
  const format = runChecks(cvText, facts, parsed.data, resume.seniority ?? "unknown").filter((check) => FORMAT_CHECKS.has(check.key));
  const result: AtsResult = { keywords, tips: analysis.tips.slice(0, 5), format };

  const { data: check, error } = await db
    .from("ats_checks")
    .insert({
      user_id: userId,
      resume_id: resume.id,
      source_url: sourceUrl,
      job_title: analysis.job_title,
      company_name: analysis.company,
      job_text: jobText.slice(0, 20_000),
      score: atsScore(keywords),
      result: json(result),
    })
    .select("id")
    .single();
  if (error) throw new Error(`Failed to save the ATS check: ${error.message}`);
  return { checkId: check.id };
}
