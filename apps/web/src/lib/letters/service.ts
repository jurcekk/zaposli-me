import "server-only";
import type { Locale } from "@/i18n/config";
import { tailorInput } from "@/lib/ai/tailor";
import { writeLetter } from "@/lib/ai/letter";
import { previewLetter } from "@/lib/ai/previews";
import type { TaskReporter } from "@/lib/ai/reporter";
import type { MatchJob } from "@/lib/ai/match";
import { getDb } from "@/lib/db";
import type { Json } from "@/lib/db/types";
import { VISIBLE_JOB } from "@/lib/jobs";
import { primaryResume } from "@/lib/matching/service";
import { ResumeData } from "@/lib/resume/schema";
import { readVersion, tailoredData } from "@/lib/tailor/service";
import { joinParagraphs, type LetterLength, type Tone } from "./text";

const JOB_COLUMNS =
  "id, title, company_name, category, seniority, technologies, summary, requirements, nice_to_have, responsibilities, language";

export async function letterJob(jobId: string | null): Promise<(MatchJob & { id: string; language: string | null }) | null> {
  if (!jobId) return null;
  const db = await getDb();
  return db.get<MatchJob & { id: string; language: string | null }>(`select ${JOB_COLUMNS} from jobs where id = ? and ${VISIBLE_JOB}`, jobId) ?? null;
}

/** The CV a letter for this job is written from: the newest version tailored to the job, else the CV itself. */
export async function letterCv(resumeId: string, jobId: string | null): Promise<ResumeData | null> {
  const db = await getDb();
  if (jobId) {
    const latest = db.get<{ id: string }>(
      "select id from resume_versions where resume_id = ? and job_id = ? order by created_at desc limit 1",
      resumeId,
      jobId,
    );
    const version = latest ? await readVersion(latest.id) : null;
    if (version) return tailoredData(version);
  }
  const resume = db.get<{ data: Json }>("select data from resumes where id = ?", resumeId);
  const parsed = ResumeData.safeParse(resume?.data);
  return parsed.success ? parsed.data : null;
}

export async function createLetter(
  jobId: string,
  options: { language: Locale | null; tone: Tone; length: LetterLength },
  reporter?: TaskReporter,
) {
  const resume = await primaryResume();
  if (!resume) return { error: "no_cv" as const };
  const job = await letterJob(jobId);
  if (!job) return { error: "no_job" as const };
  const cv = await letterCv(resume.id, job.id);
  if (!cv) return { error: "no_cv" as const };

  // The posting's language by default (the person can pick another)
  const language: Locale = options.language ?? (job.language === "en" ? "en" : "sr");
  reporter?.step("write");
  const paragraphs = await writeLetter(
    { job, cvText: tailorInput(cv), name: cv.basics.name, language, tone: options.tone, length: options.length },
    reporter?.ai(previewLetter),
  );
  reporter?.step("save");
  const db = await getDb();
  const letter = db.insert("cover_letters", {
    resume_id: resume.id,
    job_id: job.id,
    job_title: job.title,
    company_name: job.company_name,
    language,
    tone: options.tone,
    length: options.length,
    content: joinParagraphs(paragraphs),
  });
  return { letterId: letter.id };
}
