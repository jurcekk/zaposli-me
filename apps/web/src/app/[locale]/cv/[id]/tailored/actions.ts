"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { isLocale, type Locale } from "@/i18n/config";
import { isServiceError } from "@/lib/ai/client";
import { getCurrentUser } from "@/lib/auth";
import { isTemplate } from "@/lib/resume/document";
import { json } from "@/lib/resume/service";
import { createClient } from "@/lib/supabase/server";
import { createTailoredVersion, readVersion } from "@/lib/tailor/service";
import { getQuota, recordUsage } from "@/lib/usage";

export type TailorError = "auth" | "no_cv" | "no_job" | "quota" | "service" | "failed";
export type TailorResult = { error: TailorError } | { resumeId: string; versionId: string };

const locale = z.string().refine(isLocale).transform((value) => value as Locale);

/** Proposes a CV for the job from the user's primary CV. The client then opens the version. */
export async function tailorForJob(input: { jobId: string; locale: string }): Promise<TailorResult> {
  const user = await getCurrentUser();
  if (!user) return { error: "auth" };
  const parsed = z.object({ jobId: z.uuid(), locale }).parse(input);
  if (!(await getQuota(user, "tailor")).allowed) return { error: "quota" };
  try {
    const result = await createTailoredVersion(await createClient(), user.id, parsed.jobId, parsed.locale);
    if ("error" in result && result.error) return { error: result.error };
    await recordUsage(user.id, "tailor");
    return { resumeId: result.version!.resume_id, versionId: result.version!.id };
  } catch (error) {
    console.error("Tailoring failed", error);
    return { error: isServiceError(error) ? "service" : "failed" };
  }
}

/** Saves which changes are included and the template. Only the flags change: the text stays the AI's. */
export async function saveTailoredChoices(input: { versionId: string; accepted: Record<string, boolean>; template: string }) {
  const user = await getCurrentUser();
  if (!user) return { error: "auth" as const };
  const parsed = z
    .object({ versionId: z.uuid(), accepted: z.record(z.string(), z.boolean()), template: z.string().refine(isTemplate) })
    .parse(input);
  const supabase = await createClient();
  const version = await readVersion(supabase, parsed.versionId); // RLS: only the owner's
  if (!version) return { error: "failed" as const };
  const changes = version.changes.map((change) => ({ ...change, accepted: parsed.accepted[change.id] ?? change.accepted }));
  const { error } = await supabase
    .from("resume_versions")
    .update({ changes: json(changes), template: parsed.template, updated_at: new Date().toISOString() })
    .eq("id", version.id);
  if (error) {
    console.error("Failed to save tailoring choices", error);
    return { error: "failed" as const };
  }
  refresh();
  return { ok: true as const };
}
