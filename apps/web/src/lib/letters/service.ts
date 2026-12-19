import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Locale } from "@/i18n/config";
import { tailorInput } from "@/lib/ai/tailor";
import { writeLetter } from "@/lib/ai/letter";
import { previewLetter } from "@/lib/ai/previews";
import type { TaskReporter } from "@/lib/ai/reporter";
import type { MatchJob } from "@/lib/ai/match";
import type { Database } from "@/lib/database.types";
import { primaryResume } from "@/lib/matching/service";
import { ResumeData } from "@/lib/resume/schema";
import { readVersion, tailoredData } from "@/lib/tailor/service";
import { joinParagraphs, type LetterLength, type Tone } from "./text";

type Db = SupabaseClient<Database>;

const JOB_COLUMNS =
  "id, title, company_name, category, seniority, technologies, summary, requirements, nice_to_have, responsibilities, language";

export async function letterJob(db: Db, jobId: string | null): Promise<(MatchJob & { id: string; language: string | null }) | null> {
  if (!jobId) return null;
  const { data } = await db.from("jobs").select(JOB_COLUMNS).eq("id", jobId).maybeSingle();
  return data;
}

/** The CV a letter for this job is written from: the newest version tailored to the job, else the CV itself. */
export async function letterCv(db: Db, resumeId: string, jobId: string | null): Promise<ResumeData | null> {
  if (jobId) {
    const { data: latest } = await db
      .from("resume_versions")
      .select("id")
      .eq("resume_id", resumeId)
      .eq("job_id", jobId)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    const version = latest ? await readVersion(db, latest.id) : null;
    if (version) return tailoredData(version);
  }
  const { data: resume } = await db.from("resumes").select("data").eq("id", resumeId).maybeSingle();
  const parsed = ResumeData.safeParse(resume?.data);
  return parsed.success ? parsed.data : null;
}

export async function createLetter(
  db: Db,
  userId: string,
  jobId: string,
  options: { language: Locale | null; tone: Tone; length: LetterLength },
  reporter?: TaskReporter,
) {
  const resume = await primaryResume(db, userId);
  if (!resume) return { error: "no_cv" as const };
  const job = await letterJob(db, jobId);
  if (!job) return { error: "no_job" as const };
  const cv = await letterCv(db, resume.id, job.id);
  if (!cv) return { error: "no_cv" as const };

  // The posting's language by default (the person can pick another)
  const language: Locale = options.language ?? (job.language === "en" ? "en" : "sr");
  reporter?.step("write");
  const paragraphs = await writeLetter(
    { job, cvText: tailorInput(cv), name: cv.basics.name, language, tone: options.tone, length: options.length },
    reporter?.ai(previewLetter),
  );
  reporter?.step("save");
  const { data: letter, error } = await db
    .from("cover_letters")
    .insert({
      user_id: userId,
      resume_id: resume.id,
      job_id: job.id,
      job_title: job.title,
      company_name: job.company_name,
      language,
      tone: options.tone,
      length: options.length,
      content: joinParagraphs(paragraphs),
    })
    .select("id")
    .single();
  if (error) throw new Error(`Failed to save the cover letter: ${error.message}`);
  return { letterId: letter.id };
}
