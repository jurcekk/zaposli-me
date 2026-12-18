"use server";

import { redirect } from "next/navigation";
import { refresh } from "next/cache";
import { z } from "zod";
import { isLocale, type Locale } from "@/i18n/config";
import { isServiceError } from "@/lib/ai/client";
import { getCurrentUser } from "@/lib/auth";
import { ResumeFileError, type ResumeFileErrorCode } from "@/lib/resume/extract";
import { createResumeFromUpload, createReview, RESUME_BUCKET, UPLOAD_PATH } from "@/lib/resume/service";
import { createClient } from "@/lib/supabase/server";
import { getQuota } from "@/lib/usage";

export type ResumeActionError = ResumeFileErrorCode | "auth" | "consent" | "quota" | "service" | "failed";
export type ResumeActionResult = { error: ResumeActionError } | undefined;

const locale = z.string().refine(isLocale).transform((value) => value as Locale);

function failure(error: unknown): { error: ResumeActionError } {
  if (error instanceof ResumeFileError) return { error: error.code };
  console.error("CV processing failed", error);
  return { error: isServiceError(error) ? "service" : "failed" };
}

const uploadSchema = z.object({ path: z.string().regex(UPLOAD_PATH), consent: z.boolean(), locale });

/** Called after the browser uploaded the file to the user's storage folder: parse, save and review it. */
export async function processUploadedResume(input: z.input<typeof uploadSchema>): Promise<ResumeActionResult> {
  const user = await getCurrentUser();
  if (!user) return { error: "auth" };
  const { path, consent, locale } = uploadSchema.parse(input);
  if (!path.startsWith(`${user.id}/`)) return { error: "auth" };

  const supabase = await createClient();
  const removeUpload = () => supabase.storage.from(RESUME_BUCKET).remove([path]);

  // Consent to CV processing (Serbian data protection law) is given once and stored on the profile
  const { data: profile } = await supabase.from("profiles").select("consent_cv_processing_at").eq("id", user.id).single();
  if (!profile?.consent_cv_processing_at) {
    if (!consent) {
      await removeUpload();
      return { error: "consent" };
    }
    const { error } = await supabase
      .from("profiles")
      .update({ consent_cv_processing_at: new Date().toISOString() })
      .eq("id", user.id);
    if (error) {
      await removeUpload();
      return failure(error);
    }
  }

  if (!(await getQuota(user, "review")).allowed) {
    await removeUpload();
    return { error: "quota" };
  }

  let resumeId: string;
  try {
    resumeId = await createResumeFromUpload(user, path);
  } catch (error) {
    await removeUpload();
    return failure(error);
  }
  try {
    await createReview(user, resumeId, locale);
  } catch (error) {
    // The CV is saved; the review can be retried from its page
    console.error("CV review failed", error);
  }
  redirect(`/${locale}/cv/${resumeId}`);
}

const reviewSchema = z.object({ resumeId: z.uuid(), locale });

export async function reviewAgain(input: z.input<typeof reviewSchema>): Promise<ResumeActionResult> {
  const user = await getCurrentUser();
  if (!user) return { error: "auth" };
  const { resumeId, locale } = reviewSchema.parse(input);
  if (!(await getQuota(user, "review")).allowed) return { error: "quota" };
  try {
    await createReview(user, resumeId, locale); // RLS: only the user's own CV loads
  } catch (error) {
    return failure(error);
  }
  refresh();
}

const deleteSchema = z.object({ resumeId: z.uuid(), locale });

export async function deleteResume(formData: FormData) {
  const user = await getCurrentUser();
  if (!user) return;
  const { resumeId, locale } = deleteSchema.parse(Object.fromEntries(formData));
  const supabase = await createClient();
  const { data: resume } = await supabase.from("resumes").select("file_path, is_primary").eq("id", resumeId).maybeSingle();
  if (!resume) return;
  if (resume.file_path) await supabase.storage.from(RESUME_BUCKET).remove([resume.file_path]);
  await supabase.from("resumes").delete().eq("id", resumeId); // reviews and versions cascade
  if (resume.is_primary) {
    // Keep one primary CV (used for job matching): the newest remaining one
    const { data: next } = await supabase.from("resumes").select("id").order("created_at", { ascending: false }).limit(1).maybeSingle();
    if (next) await supabase.from("resumes").update({ is_primary: true }).eq("id", next.id);
  }
  redirect(`/${locale}/cv`);
}
