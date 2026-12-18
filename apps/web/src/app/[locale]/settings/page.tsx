import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { getDictionary, getLocale, type Dictionary } from "@/i18n";
import { AccountSection } from "./account-section";
import { getCurrentUser } from "@/lib/auth";
import { CITIES, WORK_MODES } from "@/lib/jobs";
import { createClient } from "@/lib/supabase/server";
import { monthlyUsage, type UsageKind } from "@/lib/usage";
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
        <AiUsage dict={dict} />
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

const USAGE_ORDER: UsageKind[] = ["review", "match", "tailor", "cover_letter", "letter_rewrite", "ats_check", "learning_plan", "chat"];

/** How much the person used their own OpenAI key this month (cost is on their OpenAI dashboard). */
async function AiUsage({ dict }: { dict: Dictionary }) {
  const user = await getCurrentUser();
  if (!user) return null;
  const usage = await monthlyUsage(user.id);
  const text = dict.settings.usage;
  const rows = USAGE_ORDER.filter((kind) => usage[kind]);
  return (
    <section className="space-y-3 rounded-lg border border-slate-200 bg-white p-6">
      <h2 className="text-lg font-semibold">{text.title}</h2>
      {rows.length ? (
        <dl className="grid grid-cols-2 gap-x-6 gap-y-1 text-sm sm:grid-cols-3">
          {rows.map((kind) => (
            <div key={kind} className="flex justify-between gap-2 border-b border-slate-100 py-1">
              <dt className="text-slate-600">{text.kinds[kind]}</dt>
              <dd className="tabular-nums">{usage[kind]}</dd>
            </div>
          ))}
        </dl>
      ) : (
        <p className="text-sm text-slate-600">{text.none}</p>
      )}
      <p className="text-xs text-slate-500">
        {text.cost}{" "}
        <a href="https://platform.openai.com/usage" target="_blank" rel="noopener noreferrer" className="underline">
          platform.openai.com/usage
        </a>
      </p>
    </section>
  );
}
