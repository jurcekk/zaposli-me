import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Locale } from "@/i18n/config";
import { previewTailor } from "@/lib/ai/previews";
import type { TaskReporter } from "@/lib/ai/reporter";
import { proposeTailoring } from "@/lib/ai/tailor";
import type { Database } from "@/lib/database.types";
import { primaryResume } from "@/lib/matching/service";
import { json } from "@/lib/resume/service";
import { ResumeData } from "@/lib/resume/schema";
import { applyChanges, buildChanges, TailorChanges, type TailorChange } from "./changes";

type Db = SupabaseClient<Database>;

const JOB_COLUMNS =
  "id, title, company_name, category, seniority, technologies, summary, requirements, nice_to_have, responsibilities";

/** Proposes a CV tailored to the job, from the user's primary CV. Returns the new version's id. */
export async function createTailoredVersion(db: Db, userId: string, jobId: string, uiLocale: Locale, reporter?: TaskReporter) {
  const resume = await primaryResume(db, userId);
  if (!resume) return { error: "no_cv" as const };
  const [{ data: job }, { data: meta }] = await Promise.all([
    db.from("jobs").select(JOB_COLUMNS).eq("id", jobId).maybeSingle(),
    db.from("resumes").select("language, template").eq("id", resume.id).single(),
  ]);
  if (!job) return { error: "no_job" as const };

  const data = ResumeData.parse(resume.data);
  const cvLanguage: Locale = meta?.language === "en" ? "en" : "sr";
  reporter?.step("tailor");
  const proposal = await proposeTailoring(data, job, cvLanguage, uiLocale, reporter?.ai(previewTailor));
  reporter?.step("save");
  const changes = buildChanges(proposal, data, job.technologies);
  console.info(
    `Tailoring proposal: ${proposal.bullets.length} bullets, ${proposal.add_skills.length} skills; ` +
      `${changes.length} changes kept, ${changes.filter((change) => change.flags.length).length} flagged`,
  );

  const { data: version, error } = await db
    .from("resume_versions")
    .insert({
      user_id: userId,
      resume_id: resume.id,
      job_id: job.id,
      job_title: `${job.title} · ${job.company_name}`,
      data: json(data), // the original CV; the tailored one is data + accepted changes
      changes: json(changes),
      language: cvLanguage,
      template: meta?.template ?? "classic",
    })
    .select("id, resume_id")
    .single();
  if (error) throw new Error(`Failed to save the tailored CV: ${error.message}`);
  return { version };
}

export type TailoredVersion = {
  id: string;
  resumeId: string;
  jobId: string | null;
  jobTitle: string | null;
  language: Locale;
  template: string;
  original: ResumeData;
  changes: TailorChange[];
  createdAt: string;
};

/** A tailored version the client can read (RLS: the owner's). */
export async function readVersion(db: Db, versionId: string): Promise<TailoredVersion | null> {
  if (!/^[0-9a-f-]{36}$/.test(versionId)) return null;
  const { data: row } = await db
    .from("resume_versions")
    .select("id, resume_id, job_id, job_title, language, template, data, changes, created_at")
    .eq("id", versionId)
    .maybeSingle();
  if (!row) return null;
  return {
    id: row.id,
    resumeId: row.resume_id,
    jobId: row.job_id,
    jobTitle: row.job_title,
    language: row.language === "en" ? "en" : "sr",
    template: row.template,
    original: ResumeData.parse(row.data),
    changes: TailorChanges.parse(row.changes),
    createdAt: row.created_at,
  };
}

export function tailoredData(version: TailoredVersion): ResumeData {
  return applyChanges(version.original, version.changes);
}
