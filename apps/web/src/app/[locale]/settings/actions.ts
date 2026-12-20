"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { getDb } from "@/lib/db";
import type { ProfileRow } from "@/lib/db/types";
import { CATEGORIES, CITIES, SENIORITIES, WORK_MODES } from "@/lib/jobs";

export type SettingsState = { status: "saved" | "error" } | null;

const Settings = z.object({
  role: z.string().trim().max(120),
  categories: z.array(z.enum(CATEGORIES)),
  seniority: z.union([z.literal(""), z.enum(SENIORITIES)]),
  cities: z.array(z.enum(CITIES)),
  workModes: z.array(z.enum(WORK_MODES)),
  remoteAbroad: z.boolean(),
});

export async function saveSettings(_previous: SettingsState, form: FormData): Promise<SettingsState> {
  const parsed = Settings.safeParse({
    role: form.get("role") ?? "",
    categories: form.getAll("categories"),
    seniority: form.get("seniority") ?? "",
    cities: form.getAll("cities"),
    workModes: form.getAll("workModes"),
    remoteAbroad: form.get("remoteAbroad") === "on",
  });
  if (!parsed.success) return { status: "error" };
  const { role, categories, seniority, cities, workModes, remoteAbroad } = parsed.data;

  const db = await getDb();
  const before = db.get<Pick<ProfileRow, "target_role" | "target_categories" | "target_seniority">>(
    "select target_role, target_categories, target_seniority from profile where id = 1",
  );
  const target = { target_role: role || null, target_categories: categories, target_seniority: seniority || null };
  const targetChanged =
    (before?.target_role ?? null) !== target.target_role ||
    (before?.target_seniority ?? null) !== target.target_seniority ||
    [...(before?.target_categories ?? [])].sort().join() !== [...categories].sort().join();

  try {
    db.transaction(() => {
      db.update(
        "profile",
        {
          ...target,
          // The position is part of the matching vectors: they are made again on next use
          ...(targetChanged && { target_embedding: null }),
          preferred_cities: cities,
          preferred_work_modes: workModes,
          open_to_remote_abroad: remoteAbroad,
        },
        "id = 1",
      );
      if (targetChanged) db.run("update resumes set embedding = null");
    });
  } catch (error) {
    console.error("Failed to save settings", error);
    return { status: "error" };
  }
  refresh();
  return { status: "saved" };
}
