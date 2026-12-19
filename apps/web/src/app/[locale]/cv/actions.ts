"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { isLocale, type Locale } from "@/i18n/config";
import { getDictionary } from "@/i18n";
import { getCurrentUser } from "@/lib/auth";
import type { FileFacts } from "@/lib/resume/checks";
import { emptyResume, resumeToText, TEMPLATES } from "@/lib/resume/document";
import type { ResumeFileErrorCode } from "@/lib/resume/extract";
import { ResumeData } from "@/lib/resume/schema";
import { json, RESUME_BUCKET } from "@/lib/resume/service";
import { createClient } from "@/lib/supabase/server";

export type ResumeActionError = ResumeFileErrorCode | "auth" | "no_key" | "service" | "failed";

const locale = z.string().refine(isLocale).transform((value) => value as Locale);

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

const primarySchema = z.object({ resumeId: z.uuid() });

/** Makes one CV the primary one: job matching, tailoring and cover letters use it. */
export async function setPrimaryResume(formData: FormData) {
  const user = await getCurrentUser();
  if (!user) return;
  const { resumeId } = primarySchema.parse(Object.fromEntries(formData));
  const supabase = await createClient();
  const { data: resume } = await supabase.from("resumes").select("id").eq("id", resumeId).maybeSingle(); // RLS: own CVs only
  if (!resume) return;
  // Mark the new one first, so a failure in between never leaves no primary CV
  const { error } = await supabase.from("resumes").update({ is_primary: true }).eq("id", resumeId);
  if (error) {
    console.error("Setting the primary CV failed", error);
    return;
  }
  await supabase.from("resumes").update({ is_primary: false }).eq("user_id", user.id).eq("is_primary", true).neq("id", resumeId);
  refresh();
}

const saveSchema = z.object({
  resumeId: z.uuid(),
  title: z.string().trim().max(120).nullable(),
  template: z.enum(TEMPLATES),
  language: z.enum(["sr", "en"]),
  data: ResumeData,
});

/** Saves a CV from the editor. Its text is rebuilt from the data, so the next review reads the edited CV. */
export async function saveResume(input: z.input<typeof saveSchema>): Promise<{ error: ResumeActionError } | { savedAt: string }> {
  const user = await getCurrentUser();
  if (!user) return { error: "auth" };
  const parsed = saveSchema.safeParse(input);
  if (!parsed.success) return { error: "failed" };
  const { resumeId, title, template, language, data } = parsed.data;

  const text = resumeToText(data, (await getDictionary(language)).cvDocument);
  const facts: FileFacts = {
    kind: "builder",
    pages: null,
    words: text.split(/\s+/).length,
    hasPhoto: false, // the templates have no photo
    links: data.basics.links.map((link) => link.url),
    isLinkedInExport: false,
  };
  const supabase = await createClient();
  const { error } = await supabase
    .from("resumes")
    .update({
      title: title || null,
      template,
      language,
      data: json(data),
      raw_text: text,
      file_facts: json(facts),
      embedding: null, // recomputed for the edited CV at the next matching
    })
    .eq("id", resumeId); // RLS: only the owner's row updates
  if (error) {
    console.error("Saving the CV failed", error);
    return { error: "failed" };
  }
  // Scores were for the old content
  await supabase.from("matches").delete().eq("resume_id", resumeId);
  return { savedAt: new Date().toISOString() };
}

const blankSchema = z.object({ locale });

/** Starts a CV from scratch in the editor, with the name and email of the signed-in account. */
export async function createBlankResume(formData: FormData) {
  const user = await getCurrentUser();
  if (!user) return;
  const { locale } = blankSchema.parse(Object.fromEntries(formData));
  const data = emptyResume();
  data.basics.name = user.name;
  data.basics.email = user.email;

  const supabase = await createClient();
  const { count } = await supabase.from("resumes").select("id", { count: "exact", head: true });
  const { data: row, error } = await supabase
    .from("resumes")
    .insert({
      user_id: user.id,
      source: "builder",
      language: locale,
      data: json(data),
      raw_text: "",
      file_facts: { kind: "builder", pages: null, words: 0, hasPhoto: false, links: [], isLinkedInExport: false },
      is_primary: (count ?? 0) === 0,
    })
    .select("id")
    .single();
  if (error) throw new Error(`Failed to create a CV: ${error.message}`);
  redirect(`/${locale}/cv/${row.id}/edit`);
}
