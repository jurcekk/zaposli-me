"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { isLocale, type Locale } from "@/i18n/config";
import { getDictionary } from "@/i18n";
import { getDb } from "@/lib/db";
import type { FileFacts } from "@/lib/resume/checks";
import { emptyResume, resumeToText, TEMPLATES } from "@/lib/resume/document";
import type { ResumeFileErrorCode } from "@/lib/resume/extract";
import { ResumeData } from "@/lib/resume/schema";
import { removeUpload } from "@/lib/resume/uploads";

export type ResumeActionError = ResumeFileErrorCode | "no_key" | "service" | "failed";

const locale = z.string().refine(isLocale).transform((value) => value as Locale);

const deleteSchema = z.object({ resumeId: z.uuid(), locale });

export async function deleteResume(formData: FormData) {
  const { resumeId, locale } = deleteSchema.parse(Object.fromEntries(formData));
  const db = await getDb();
  const resume = db.get<{ file_path: string | null; is_primary: boolean }>("select file_path, is_primary from resumes where id = ?", resumeId);
  if (!resume) return;
  db.transaction(() => {
    db.run("delete from resumes where id = ?", resumeId); // reviews, versions and matches cascade
    // Keep one primary CV (used for job matching): the newest remaining one
    if (resume.is_primary) db.run("update resumes set is_primary = 1 where id = (select id from resumes order by created_at desc limit 1)");
  });
  if (resume.file_path) await removeUpload(resume.file_path);
  redirect(`/${locale}/cv`);
}

type Result = { ok: true } | { error: "failed" };

/** Makes one CV the primary one: job matching, tailoring and cover letters use it. */
export async function setPrimaryResume(input: { resumeId: string }): Promise<Result> {
  const parsed = z.object({ resumeId: z.uuid() }).safeParse(input);
  if (!parsed.success) return { error: "failed" };
  const { resumeId } = parsed.data;
  const db = await getDb();
  const found = db.transaction(() => {
    if (!db.run("update resumes set is_primary = 1 where id = ?", resumeId)) return false;
    db.run("update resumes set is_primary = 0 where is_primary = 1 and id <> ?", resumeId);
    return true;
  });
  refresh();
  return found ? { ok: true } : { error: "failed" };
}

const Title = z.string().trim().max(120);

/** Names a CV; only the person sees the name. An empty one brings back the default. */
export async function renameResume(input: { resumeId: string; title: string }): Promise<Result> {
  const parsed = z.object({ resumeId: z.uuid(), title: Title }).safeParse(input);
  if (!parsed.success) return { error: "failed" };
  const { resumeId, title } = parsed.data;
  if (!(await getDb()).update("resumes", { title: title || null }, "id = ?", resumeId)) return { error: "failed" };
  refresh();
  return { ok: true };
}

const saveSchema = z.object({
  resumeId: z.uuid(),
  title: Title.nullable(),
  template: z.enum(TEMPLATES),
  language: z.enum(["sr", "en"]),
  data: ResumeData,
});

/** Saves a CV from the editor. Its text is rebuilt from the data, so the next review reads the edited CV. */
export async function saveResume(input: z.input<typeof saveSchema>): Promise<{ error: ResumeActionError } | { savedAt: string }> {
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
  const db = await getDb();
  const saved = db.transaction(() => {
    const changed = db.update(
      "resumes",
      {
        title: title || null,
        template,
        language,
        data,
        raw_text: text,
        file_facts: facts,
        embedding: null, // recomputed for the edited CV at the next matching
      },
      "id = ?",
      resumeId,
    );
    // Scores were for the old content
    if (changed) db.run("delete from matches where resume_id = ?", resumeId);
    return changed > 0;
  });
  if (!saved) return { error: "failed" };
  return { savedAt: new Date().toISOString() };
}

const blankSchema = z.object({ locale });

/** Starts a CV from scratch in the editor. */
export async function createBlankResume(formData: FormData) {
  const { locale } = blankSchema.parse(Object.fromEntries(formData));
  const db = await getDb();
  const { count } = db.get<{ count: number }>("select count(*) as count from resumes")!;
  const row = db.insert("resumes", {
    source: "builder",
    language: locale,
    data: emptyResume(),
    raw_text: "",
    file_facts: { kind: "builder", pages: null, words: 0, hasPhoto: false, links: [], isLinkedInExport: false },
    is_primary: count === 0,
  });
  redirect(`/${locale}/cv/${row.id}/edit`);
}
