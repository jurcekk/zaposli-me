"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { CITIES, WORK_MODES } from "@/lib/jobs";
import { createClient } from "@/lib/supabase/server";

export type SettingsState = { status: "saved" | "error" } | null;

const Settings = z.object({
  cities: z.array(z.enum(CITIES)),
  workModes: z.array(z.enum(WORK_MODES)),
  remoteAbroad: z.boolean(),
  digest: z.enum(["off", "daily", "weekly"]),
});

export async function saveSettings(_previous: SettingsState, form: FormData): Promise<SettingsState> {
  const user = await getCurrentUser();
  if (!user) return { status: "error" };
  const parsed = Settings.safeParse({
    cities: form.getAll("cities"),
    workModes: form.getAll("workModes"),
    remoteAbroad: form.get("remoteAbroad") === "on",
    digest: form.get("digest"),
  });
  if (!parsed.success) return { status: "error" };

  const supabase = await createClient();
  const [profile, prefs] = await Promise.all([
    supabase
      .from("profiles")
      .update({
        preferred_cities: parsed.data.cities,
        preferred_work_modes: parsed.data.workModes,
        open_to_remote_abroad: parsed.data.remoteAbroad,
      })
      .eq("id", user.id),
    supabase
      .from("email_prefs")
      .upsert({ user_id: user.id, digest: parsed.data.digest, updated_at: new Date().toISOString() }),
  ]);
  if (profile.error || prefs.error) {
    console.error("Failed to save settings", profile.error ?? prefs.error);
    return { status: "error" };
  }
  refresh();
  return { status: "saved" };
}
