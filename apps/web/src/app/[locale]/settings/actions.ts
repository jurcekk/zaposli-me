"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { CATEGORIES, CITIES, SENIORITIES, WORK_MODES } from "@/lib/jobs";
import { createClient } from "@/lib/supabase/server";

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
  const user = await getCurrentUser();
  if (!user) return { status: "error" };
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

  const supabase = await createClient();
  const { data: before } = await supabase
    .from("profiles")
    .select("target_role, target_categories, target_seniority")
    .eq("id", user.id)
    .single();
  const target = { target_role: role || null, target_categories: categories, target_seniority: seniority || null };
  const targetChanged =
    (before?.target_role ?? null) !== target.target_role ||
    (before?.target_seniority ?? null) !== target.target_seniority ||
    [...(before?.target_categories ?? [])].sort().join() !== [...categories].sort().join();

  const { error } = await supabase
    .from("profiles")
    .update({
      ...target,
      // The position is part of the matching vectors: they are made again on next use
      ...(targetChanged && { target_embedding: null }),
      preferred_cities: cities,
      preferred_work_modes: workModes,
      open_to_remote_abroad: remoteAbroad,
    })
    .eq("id", user.id);
  if (!error && targetChanged) {
    const cleared = await supabase.from("resumes").update({ embedding: null }).eq("user_id", user.id);
    if (cleared.error) console.error("Failed to clear CV vectors", cleared.error);
  }
  if (error) {
    console.error("Failed to save settings", error);
    return { status: "error" };
  }
  refresh();
  return { status: "saved" };
}
