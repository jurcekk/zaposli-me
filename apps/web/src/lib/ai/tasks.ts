import "server-only";
import { z } from "zod";
import { isLocale, type Locale } from "@/i18n/config";
import { aiErrorCode } from "@/lib/ai/client";
import { rewriteParagraph } from "@/lib/ai/letter";
import { previewRewrite } from "@/lib/ai/previews";
import { TaskError, type TaskPlan, type TaskReporter } from "@/lib/ai/reporter";
import { tailorInput } from "@/lib/ai/tailor";
import { FetchJobFailure } from "@/lib/ats/fetch-job";
import { runAtsCheck } from "@/lib/ats/service";
import { getDb } from "@/lib/db";
import type { CoverLetterRow } from "@/lib/db/types";
import { createLetter, createPostingLetter, letterCv, letterPosting } from "@/lib/letters/service";
import { LENGTHS, TONES, type Tone } from "@/lib/letters/text";
import { matchOneJob, refreshMatches } from "@/lib/matching/service";
import { ResumeFileError } from "@/lib/resume/extract";
import { createResumeFromUpload, createReview } from "@/lib/resume/service";
import { removeUpload, UPLOAD_NAME } from "@/lib/resume/uploads";
import { createTailoredVersion } from "@/lib/tailor/service";
import { recordUsage } from "@/lib/usage";

/**
 * Every AI action the app offers, run through /api/ai/<name> so the page can show real progress.
 * Each has a plan (its steps, weighted by how long they usually take), its input, and the work.
 */

const locale = z.string().refine(isLocale).transform((value) => value as Locale);

type TaskDefinition<I extends z.ZodType> = {
  plan: TaskPlan;
  input: I;
  run: (input: z.infer<I>, reporter: TaskReporter) => Promise<unknown>;
};

function task<I extends z.ZodType>(definition: TaskDefinition<I>) {
  return {
    plan: definition.plan,
    /** Validates the request body: a function that runs the task, or null for invalid input. */
    prepare(body: unknown) {
      const parsed = definition.input.safeParse(body);
      return parsed.success ? (reporter: TaskReporter) => definition.run(parsed.data, reporter) : null;
    },
  };
}

const Paragraphs = z.array(z.string().max(4000)).max(20);

// How a letter is written; language null: the posting's own
const LetterOptions = z.object({ language: locale.nullable(), tone: z.enum(TONES), length: z.enum(LENGTHS) });

// A posting from outside our listings, pasted or as a link, with the CV to compare or write from
const GivenPosting = z.object({ resumeId: z.uuid(), text: z.string().max(30_000), url: z.string().max(2000) });

export const AI_TASKS = {
  /** A new CV: read the file, structure it, review it. */
  "cv-upload": task({
    plan: [
      { key: "read", weight: 5 },
      { key: "parse", weight: 45 },
      { key: "review", weight: 45 },
      { key: "save", weight: 5 },
    ],
    // The file is stored first (POST /api/uploads); this gets its name. title: how the person calls this CV, if they said
    input: z.object({ upload: z.string().regex(UPLOAD_NAME), title: z.string().trim().max(120), locale }),
    async run({ upload, title, locale }, reporter) {
      let resumeId: string;
      try {
        resumeId = await createResumeFromUpload(upload, title, reporter);
      } catch (error) {
        await removeUpload(upload);
        throw error;
      }
      let overall: number;
      try {
        ({ overall } = await createReview(resumeId, locale, reporter));
      } catch (error) {
        // The CV is saved; the review can be retried from its page
        console.error("CV review failed", error);
        return { href: `/${locale}/cv/${resumeId}`, reviewed: false };
      }
      return { href: `/${locale}/cv/${resumeId}`, reviewed: true, overall };
    },
  }),

  "cv-review": task({
    plan: [
      { key: "review", weight: 95 },
      { key: "save", weight: 5 },
    ],
    input: z.object({ resumeId: z.uuid(), locale }),
    async run({ resumeId, locale }, reporter) {
      const { overall } = await createReview(resumeId, locale, reporter);
      return { overall };
    },
  }),

  /** Up to 10 new jobs for the primary CV ("For you"). */
  "find-matches": task({
    plan: [
      { key: "search", weight: 10 },
      { key: "score", weight: 90 },
    ],
    input: z.object({ locale }),
    async run({ locale }, reporter) {
      const { scored } = await refreshMatches(locale, 10, reporter);
      await recordUsage("match", scored);
      return { scored };
    },
  }),

  /** One job against the primary CV (the job page's match test). */
  "job-match": task({
    plan: [
      { key: "prepare", weight: 10 },
      { key: "score", weight: 90 },
    ],
    input: z.object({ jobId: z.uuid(), locale }),
    async run({ jobId, locale }, reporter) {
      // 0 when the job was already scored: the page then shows the stored result
      const scored = await matchOneJob(jobId, locale, reporter);
      if (scored) await recordUsage("match", scored);
      return { scored };
    },
  }),

  tailor: task({
    plan: [
      { key: "tailor", weight: 95 },
      { key: "save", weight: 5 },
    ],
    input: z.object({ jobId: z.uuid(), locale }),
    async run({ jobId, locale }, reporter) {
      const result = await createTailoredVersion(jobId, locale, reporter);
      if ("error" in result && result.error) throw new TaskError(result.error);
      await recordUsage("tailor");
      return { href: `/${locale}/cv/${result.version!.resume_id}/tailored/${result.version!.id}` };
    },
  }),

  "cover-letter": task({
    plan: [
      { key: "write", weight: 95 },
      { key: "save", weight: 5 },
    ],
    input: z.object({ jobId: z.uuid(), options: LetterOptions, locale }),
    async run({ jobId, options, locale }, reporter) {
      const result = await createLetter(jobId, options, reporter);
      if (!result.letterId) throw new TaskError(result.error ?? "failed");
      await recordUsage("cover_letter");
      return { href: `/${locale}/letters/${result.letterId}` };
    },
  }),

  /** A letter for a posting from elsewhere, given on the ATS page or already checked there. */
  "posting-letter": task({
    plan: [
      { key: "fetch", weight: 10 },
      { key: "write", weight: 85 },
      { key: "save", weight: 5 },
    ],
    input: z.object({ source: z.union([z.object({ atsCheckId: z.uuid() }), GivenPosting]), options: LetterOptions, locale }),
    async run({ source, options, locale }, reporter) {
      const result = await createPostingLetter(source, options, reporter);
      if (!result.letterId) throw new TaskError(result.error ?? "failed");
      await recordUsage("cover_letter");
      return { href: `/${locale}/letters/${result.letterId}` };
    },
  }),

  /** One paragraph of a letter, as it is on screen (saved or not); the page puts it in place. */
  "letter-rewrite": task({
    plan: [{ key: "write", weight: 1 }],
    input: z
      .object({ letterId: z.uuid(), paragraphs: Paragraphs.min(1), index: z.number().int().min(0), hint: z.string().max(500) })
      .refine((value) => value.index < value.paragraphs.length),
    async run({ letterId, paragraphs, index, hint }, reporter) {
      const letter = (await getDb()).get<Pick<CoverLetterRow, "resume_id" | "job_id" | "job_text" | "language" | "tone">>(
        "select resume_id, job_id, job_text, language, tone from cover_letters where id = ?",
        letterId,
      );
      if (!letter?.resume_id) throw new TaskError("no_cv");
      const [cv, posting] = await Promise.all([letterCv(letter.resume_id, letter.job_id), letterPosting(letter)]);
      if (!cv) throw new TaskError("no_cv");
      reporter.step("write");
      const paragraph = await rewriteParagraph(
        {
          paragraphs,
          index,
          hint: hint.trim() || null,
          cvText: tailorInput(cv),
          posting,
          language: letter.language === "en" ? "en" : "sr",
          tone: (TONES as readonly string[]).includes(letter.tone) ? (letter.tone as Tone) : "formal",
        },
        reporter.ai(previewRewrite),
      );
      await recordUsage("letter_rewrite");
      return { paragraph };
    },
  }),

  ats: task({
    plan: [
      { key: "fetch", weight: 10 },
      { key: "analyze", weight: 85 },
      { key: "save", weight: 5 },
    ],
    input: GivenPosting.extend({ locale }),
    async run({ locale, ...posting }, reporter) {
      const result = await runAtsCheck(posting, locale, reporter);
      if (!result.checkId) throw new TaskError(result.error ?? "failed");
      await recordUsage("ats_check");
      return { href: `/${locale}/ats/${result.checkId}` };
    },
  }),
};

export type AiTaskName = keyof typeof AI_TASKS;

export function isAiTask(name: string): name is AiTaskName {
  return Object.hasOwn(AI_TASKS, name);
}

/** The error code a page shows for a failed task. */
export function taskErrorCode(task: string, error: unknown): string {
  if (error instanceof TaskError) return error.code;
  if (error instanceof FetchJobFailure) return error.code;
  if (error instanceof ResumeFileError) return error.code;
  console.error(`AI task ${task} failed`, error);
  return aiErrorCode(error);
}
