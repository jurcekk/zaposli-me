import "server-only";
import type { Locale } from "@/i18n/config";
import { tailorInput } from "@/lib/ai/tailor";
import { jobPosting, writeLetter, writePostingLetter } from "@/lib/ai/letter";
import { previewLetter } from "@/lib/ai/previews";
import type { TaskReporter } from "@/lib/ai/reporter";
import type { MatchJob } from "@/lib/ai/match";
import { readPosting } from "@/lib/ats/posting";
import { getDb } from "@/lib/db";
import type { AtsCheckRow, CoverLetterRow, Json } from "@/lib/db/types";
import { VISIBLE_JOB } from "@/lib/jobs";
import { primaryResume } from "@/lib/matching/service";
import { ResumeData } from "@/lib/resume/schema";
import { readVersion, tailoredData } from "@/lib/tailor/service";
import { detectLanguage, joinParagraphs, type LetterLength, type Tone } from "./text";

/** language: null writes in the posting's own language. */
type LetterOptions = { language: Locale | null; tone: Tone; length: LetterLength };

const JOB_COLUMNS =
  "id, title, company_name, category, seniority, technologies, summary, requirements, nice_to_have, responsibilities, language";

async function letterJob(jobId: string): Promise<(MatchJob & { id: string; language: string | null }) | null> {
  const db = await getDb();
  return db.get<MatchJob & { id: string; language: string | null }>(`select ${JOB_COLUMNS} from jobs where id = ? and ${VISIBLE_JOB}`, jobId) ?? null;
}

/** The posting a letter answers: one of our jobs, or the text it was pasted as. Null once our job is gone. */
export async function letterPosting(letter: Pick<CoverLetterRow, "job_id" | "job_text">): Promise<string | null> {
  if (!letter.job_id) return letter.job_text;
  const job = await letterJob(letter.job_id);
  return job && jobPosting(job);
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

/** A letter for one of our jobs, from the primary CV. */
export async function createLetter(jobId: string, options: LetterOptions, reporter?: TaskReporter) {
  const resume = await primaryResume();
  if (!resume) return { error: "no_cv" as const };
  const job = await letterJob(jobId);
  if (!job) return { error: "no_job" as const };
  const cv = await letterCv(resume.id, job.id);
  if (!cv) return { error: "no_cv" as const };

  const language: Locale = options.language ?? (job.language === "en" ? "en" : "sr");
  reporter?.step("write");
  const paragraphs = await writeLetter(
    { posting: jobPosting(job), cvText: tailorInput(cv), name: cv.basics.name, language, tone: options.tone, length: options.length },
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

/** What a letter outside our listings is for: a posting given now, or the one an ATS check was made for. */
export type PostingSource = { atsCheckId: string } | { resumeId: string; text: string; url: string };

/** A letter for a posting from elsewhere. The posting is kept with the letter, for rewriting its paragraphs later. */
export async function createPostingLetter(source: PostingSource, options: LetterOptions, reporter?: TaskReporter) {
  const db = await getDb();
  const check =
    "atsCheckId" in source
      ? db.get<Pick<AtsCheckRow, "id" | "resume_id" | "job_text" | "source_url" | "job_title" | "company_name">>(
          "select id, resume_id, job_text, source_url, job_title, company_name from ats_checks where id = ?",
          source.atsCheckId,
        )
      : undefined;
  if ("atsCheckId" in source && !check) return { error: "no_job" as const };

  // The CV of the check may have been deleted since: then the primary one
  const resumeId = "resumeId" in source ? source.resumeId : (check?.resume_id ?? (await primaryResume())?.id);
  const cv = resumeId ? await letterCv(resumeId, null) : null;
  if (!resumeId || !cv) return { error: "no_cv" as const };

  const posting = await readPosting("atsCheckId" in source ? { text: check!.job_text, url: "" } : source, reporter);
  if (!posting) return { error: "too_short" as const };

  const language = options.language ?? detectLanguage(posting.text);
  reporter?.step("write");
  const letter = await writePostingLetter(
    { posting: posting.text, cvText: tailorInput(cv), name: cv.basics.name, language, tone: options.tone, length: options.length },
    reporter?.ai(previewLetter),
  );
  if (!letter) return { error: "not_job" as const };
  reporter?.step("save");
  const { id } = db.insert("cover_letters", {
    resume_id: resumeId,
    ats_check_id: check?.id ?? null,
    job_title: check?.job_title ?? letter.jobTitle,
    company_name: check?.company_name ?? letter.company,
    job_text: posting.text,
    source_url: check?.source_url ?? posting.url,
    language,
    tone: options.tone,
    length: options.length,
    content: joinParagraphs(letter.paragraphs),
  });
  return { letterId: id };
}
