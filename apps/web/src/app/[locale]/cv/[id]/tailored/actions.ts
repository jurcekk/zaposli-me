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
    .parse(input);
  const version = await readVersion(parsed.versionId);
  if (!version) return { error: "failed" as const };
  const changes = version.changes.map((change) => ({ ...change, accepted: parsed.accepted[change.id] ?? change.accepted }));
  (await getDb()).update("resume_versions", { changes, template: parsed.template }, "id = ?", version.id);
  refresh();
  return { ok: true as const };
}
