"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { isLocale } from "@/i18n/config";
import { deleteUserAccount } from "@/lib/account/service";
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

export type DeleteAccountState = { status: "confirm" | "error" } | null;

/** Deletes the account and all its data, after the person typed the confirmation word. */
export async function deleteAccount(_previous: DeleteAccountState, form: FormData): Promise<DeleteAccountState> {
  const user = await getCurrentUser();
  if (!user) return { status: "error" };
  const confirmation = String(form.get("confirm") ?? "").trim().toUpperCase();
  if (confirmation !== "OBRIŠI" && confirmation !== "OBRISI" && confirmation !== "DELETE") return { status: "confirm" };
  const locale = String(form.get("locale"));
  try {
    await deleteUserAccount(user.id);
  } catch (error) {
    console.error("Account deletion failed", error);
    return { status: "error" };
  }
  await (await createClient()).auth.signOut(); // clears the session cookies
  redirect(`/${isLocale(locale) ? locale : "sr"}?account=deleted`);
}
