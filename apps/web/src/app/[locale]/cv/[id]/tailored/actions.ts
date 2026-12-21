"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { getDb } from "@/lib/db";
import { isTemplate } from "@/lib/resume/document";
import { readVersion } from "@/lib/tailor/service";

/** Saves which changes are included and the template. Only the flags change: the text stays the AI's. */
export async function saveTailoredChoices(input: { versionId: string; accepted: Record<string, boolean>; template: string }) {
  const parsed = z
    .object({ versionId: z.uuid(), accepted: z.record(z.string(), z.boolean()), template: z.string().refine(isTemplate) })
    .safeParse(input);
  const version = parsed.success ? await readVersion(parsed.data.versionId) : null;
  if (!parsed.success || !version) return { error: "failed" as const };
  const { accepted, template } = parsed.data;
  const changes = version.changes.map((change) => ({ ...change, accepted: accepted[change.id] ?? change.accepted }));
  (await getDb()).update("resume_versions", { changes, template }, "id = ?", version.id);
  refresh();
  return { ok: true as const };
}
