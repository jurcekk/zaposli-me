"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { isLocale, type Locale } from "@/i18n/config";
import { isServiceError } from "@/lib/ai/client";
import { rewriteParagraph } from "@/lib/ai/letter";
import { tailorInput } from "@/lib/ai/tailor";
import { getCurrentUser } from "@/lib/auth";
import { createLetter, letterCv, letterJob } from "@/lib/letters/service";
import { joinParagraphs, LENGTHS, TONES, type Tone } from "@/lib/letters/text";
import { createClient } from "@/lib/supabase/server";
import { getQuota, recordUsage } from "@/lib/usage";

export type LetterError = "auth" | "no_cv" | "no_job" | "quota" | "service" | "failed";

const language = z.string().refine(isLocale).transform((value) => value as Locale);

function failure(error: unknown): { error: LetterError } {
  console.error("Cover letter failed", error);
  return { error: isServiceError(error) ? "service" : "failed" };
}

export async function createCoverLetter(input: {
  jobId: string;
  language: string;
  tone: string;
  length: string;
}): Promise<{ error: LetterError } | { letterId: string }> {
  const user = await getCurrentUser();
  if (!user) return { error: "auth" };
  const parsed = z
    .object({ jobId: z.uuid(), language, tone: z.enum(TONES), length: z.enum(LENGTHS) })
    .parse(input);
  if (!(await getQuota(user, "cover_letter")).allowed) return { error: "quota" };
  try {
    const result = await createLetter(await createClient(), user.id, parsed.jobId, parsed);
    if (!result.letterId) return { error: result.error ?? "failed" };
    await recordUsage(user.id, "cover_letter");
    return { letterId: result.letterId };
  } catch (error) {
    return failure(error);
  }
}

const Paragraphs = z.array(z.string().max(4000)).max(20);

export async function saveLetter(input: { letterId: string; paragraphs: string[] }): Promise<{ error: LetterError } | { ok: true }> {
  const user = await getCurrentUser();
  if (!user) return { error: "auth" };
  const parsed = z.object({ letterId: z.uuid(), paragraphs: Paragraphs }).parse(input);
  const { error } = await (await createClient())
    .from("cover_letters")
    .update({ content: joinParagraphs(parsed.paragraphs), updated_at: new Date().toISOString() })
    .eq("id", parsed.letterId); // RLS: only the owner's letter
  if (error) return failure(error);
  refresh();
  return { ok: true };
}

/** Rewrites one paragraph of the letter as it is on screen (saved or not); the client puts it in place. */
export async function rewriteLetterParagraph(input: {
  letterId: string;
  paragraphs: string[];
  index: number;
  hint: string;
}): Promise<{ error: LetterError } | { paragraph: string }> {
  const user = await getCurrentUser();
  if (!user) return { error: "auth" };
  const parsed = z
    .object({ letterId: z.uuid(), paragraphs: Paragraphs.min(1), index: z.number().int().min(0), hint: z.string().max(500) })
    .refine((value) => value.index < value.paragraphs.length)
    .parse(input);
  if (!(await getQuota(user, "letter_rewrite")).allowed) return { error: "quota" };

  const supabase = await createClient();
  const { data: letter } = await supabase
    .from("cover_letters")
    .select("resume_id, job_id, language, tone")
    .eq("id", parsed.letterId)
    .maybeSingle(); // RLS: only the owner's letter
  if (!letter?.resume_id) return { error: "no_cv" };
  try {
    const [cv, job] = await Promise.all([letterCv(supabase, letter.resume_id, letter.job_id), letterJob(supabase, letter.job_id)]);
    if (!cv) return { error: "no_cv" };
    const paragraph = await rewriteParagraph({
      paragraphs: parsed.paragraphs,
      index: parsed.index,
      hint: parsed.hint.trim() || null,
      cvText: tailorInput(cv),
      job,
      language: letter.language === "en" ? "en" : "sr",
      tone: (TONES as readonly string[]).includes(letter.tone) ? (letter.tone as Tone) : "formal",
    });
    await recordUsage(user.id, "letter_rewrite");
    return { paragraph };
  } catch (error) {
    return failure(error);
  }
}
