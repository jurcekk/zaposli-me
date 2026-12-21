import "server-only";
import type { Locale } from "@/i18n/config";
import { analyzeAts } from "@/lib/ai/ats";
import { previewAts } from "@/lib/ai/previews";
import type { TaskReporter } from "@/lib/ai/reporter";
import { getDb } from "@/lib/db";
import type { ResumeRow } from "@/lib/db/types";
import { runChecks, type CheckResult, type FileFacts } from "@/lib/resume/checks";
import { ResumeData } from "@/lib/resume/schema";
import { resumeText } from "@/lib/tailor/changes";
import { atsScore, resolveKeywords, type AtsKeyword } from "./keywords";
import { readPosting } from "./posting";

// The format checks an ATS cares about (parsing, contact, structure, dates; a photo can break parsing)
const FORMAT_CHECKS = new Set(["length", "contact", "sections", "experience_dates", "photo"]);

export type AtsResult = { keywords: AtsKeyword[]; tips: string[]; format: CheckResult[] };

export async function runAtsCheck(input: { resumeId: string; text: string; url: string }, locale: Locale, reporter?: TaskReporter) {
  const db = await getDb();
  const resume = db.get<Pick<ResumeRow, "id" | "raw_text" | "data" | "file_facts" | "seniority">>(
    "select id, raw_text, data, file_facts, seniority from resumes where id = ?",
    input.resumeId,
  );
  const parsed = ResumeData.safeParse(resume?.data);
  if (!resume || !parsed.success) return { error: "no_cv" as const };

  const posting = await readPosting(input, reporter);
  if (!posting) return { error: "too_short" as const };

  const cvText = resume.raw_text || resumeText(parsed.data);
  reporter?.step("analyze");
  const analysis = await analyzeAts(posting.text, cvText, locale, reporter?.ai(previewAts));
  if (!analysis.is_job_posting) return { error: "not_job" as const };
  reporter?.step("save");

  const keywords = resolveKeywords(analysis.keywords, cvText);
  const facts = (resume.file_facts ?? { kind: "builder", pages: null, words: 0, hasPhoto: false, links: [], isLinkedInExport: false }) as FileFacts;
  const format = runChecks(cvText, facts, parsed.data, resume.seniority ?? "unknown").filter((check) => FORMAT_CHECKS.has(check.key));
  const result: AtsResult = { keywords, tips: analysis.tips.slice(0, 5), format };

  const check = db.insert("ats_checks", {
    resume_id: resume.id,
    source_url: posting.url,
    job_title: analysis.job_title,
    company_name: analysis.company,
    job_text: posting.text,
    score: atsScore(keywords),
    result,
  });
  return { checkId: check.id };
}
