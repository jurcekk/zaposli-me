import "server-only";
import type { Locale } from "@/i18n/config";
import { previewTailor } from "@/lib/ai/previews";
import type { TaskReporter } from "@/lib/ai/reporter";
import { proposeTailoring } from "@/lib/ai/tailor";
import { getDb } from "@/lib/db";
import type { JobRow, ResumeRow, ResumeVersionRow } from "@/lib/db/types";
import { VISIBLE_JOB } from "@/lib/jobs";
import { primaryResume } from "@/lib/matching/service";
import { ResumeData } from "@/lib/resume/schema";
import { applyChanges, buildChanges, TailorChanges, type TailorChange } from "./changes";

const JOB_COLUMNS =
  "id, title, company_name, category, seniority, technologies, summary, requirements, nice_to_have, responsibilities";

type TailorJob = Pick<
  JobRow,
  "id" | "title" | "company_name" | "category" | "seniority" | "technologies" | "summary" | "requirements" | "nice_to_have" | "responsibilities"
>;

/** Proposes a CV tailored to the job, from the primary CV. Returns the new version's id. */
export async function createTailoredVersion(jobId: string, uiLocale: Locale, reporter?: TaskReporter) {
  const resume = await primaryResume();
  if (!resume) return { error: "no_cv" as const };
  const db = await getDb();
  const job = db.get<TailorJob>(`select ${JOB_COLUMNS} from jobs where id = ? and ${VISIBLE_JOB}`, jobId);
  const meta = db.get<Pick<ResumeRow, "language" | "template">>("select language, template from resumes where id = ?", resume.id);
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

  const version = db.insert<{ id: string; resume_id: string }>(
    "resume_versions",
    {
      resume_id: resume.id,
      job_id: job.id,
      job_title: `${job.title} · ${job.company_name}`,
      data, // the original CV; the tailored one is data + accepted changes
      changes,
      language: cvLanguage,
      template: meta?.template ?? "classic",
    },
    "id, resume_id",
  );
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

export async function readVersion(versionId: string): Promise<TailoredVersion | null> {
  if (!/^[0-9a-f-]{36}$/.test(versionId)) return null;
  const db = await getDb();
  const row = db.get<ResumeVersionRow>(
    "select id, resume_id, job_id, job_title, language, template, data, changes, created_at from resume_versions where id = ?",
    versionId,
  );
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
