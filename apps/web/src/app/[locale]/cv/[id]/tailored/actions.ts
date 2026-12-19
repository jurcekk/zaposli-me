"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { isTemplate } from "@/lib/resume/document";
import { json } from "@/lib/resume/service";
import { createClient } from "@/lib/supabase/server";
import { readVersion } from "@/lib/tailor/service";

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
