import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { getDictionary, getLocale, type Dictionary } from "@/i18n";
import { AccountSection } from "./account-section";
import { getCurrentUser } from "@/lib/auth";
import { CITIES, WORK_MODES } from "@/lib/jobs";
import { createClient } from "@/lib/supabase/server";
import { SettingsForm } from "./settings-form";

export async function generateMetadata(): Promise<Metadata> {
  const dict = await getDictionary();
  return { title: dict.settings.title, robots: { index: false } };
}

export default async function SettingsPage() {
  const locale = await getLocale();
  const dict = await getDictionary(locale);
  return (
    <div className="mx-auto max-w-3xl space-y-6 px-4 py-8">
      <h1 className="text-2xl font-bold">{dict.settings.title}</h1>
      <Suspense fallback={<p className="text-sm text-slate-500">{dict.common.loading}</p>}>
        <Settings dict={dict} />
        <AccountSection locale={locale} labels={dict.account} />
      </Suspense>
    </div>
  );
}

async function Settings({ dict }: { dict: Dictionary }) {
  const user = await getCurrentUser();
  if (!user) notFound();
  const supabase = await createClient();
  const [{ data: profile }, { data: prefs }] = await Promise.all([
    supabase.from("profiles").select("preferred_cities, preferred_work_modes, open_to_remote_abroad").eq("id", user.id).single(),
    supabase.from("email_prefs").select("digest").eq("user_id", user.id).maybeSingle(),
  ]);
  return (
    <SettingsForm
      values={{
        cities: profile?.preferred_cities ?? [],
        workModes: profile?.preferred_work_modes ?? [],
        remoteAbroad: profile?.open_to_remote_abroad ?? true,
        digest: prefs?.digest ?? "weekly",
      }}
      cities={CITIES}
      workModes={WORK_MODES.map((mode) => ({ value: mode, label: dict.workMode[mode] }))}
      labels={dict.settings}
    />
  );
}
