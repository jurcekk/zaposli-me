import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ExternalLink, Settings as SettingsIcon, Sparkles } from "lucide-react";
import { getDictionary, getLocale, type Dictionary } from "@/i18n";
import { getCurrentUser } from "@/lib/auth";
import { CATEGORIES, CITIES, SENIORITIES, WORK_MODES } from "@/lib/jobs";
import { createClient } from "@/lib/supabase/server";
import { loadTarget } from "@/lib/target";
import { monthlyUsage, type UsageKind } from "@/lib/usage";
import { SettingsForm } from "./settings-form";
import { PageHeader } from "@/components/ui";

export async function generateMetadata(): Promise<Metadata> {
  const dict = await getDictionary();
  return { title: dict.settings.title, robots: { index: false } };
}

export default async function SettingsPage() {
  const locale = await getLocale();
  const dict = await getDictionary(locale);
  return (
    <div className="mx-auto max-w-3xl space-y-6 px-4 py-10 sm:px-6">
      <PageHeader icon={SettingsIcon} color="slate" title={dict.settings.title} />
      <Suspense fallback={<div className="skeleton h-64" />}>
        <Settings dict={dict} />
        <AiUsage dict={dict} />
      </Suspense>
    </div>
  );
}

async function Settings({ dict }: { dict: Dictionary }) {
  const user = await getCurrentUser();
  if (!user) notFound();
  const supabase = await createClient();
  const [{ data: profile }, target] = await Promise.all([
    supabase
      .from("profiles")
      .select("target_role, target_categories, target_seniority, preferred_cities, preferred_work_modes, open_to_remote_abroad")
      .eq("id", user.id)
      .single(),
    loadTarget(supabase, user.id),
  ]);
  // What the CV suggests, shown while the person hasn't set a position of their own
  const fromCv =
    target?.source === "cv"
      ? [target.role, ...target.categories.map((c) => dict.category[c]), target.seniority ? dict.seniority[target.seniority] : null]
          .filter(Boolean)
          .join(" · ")
      : null;
  return (
    <SettingsForm
      values={{
        role: profile?.target_role ?? "",
        categories: profile?.target_categories ?? [],
        seniority: profile?.target_seniority ?? "",
        cities: profile?.preferred_cities ?? [],
        workModes: profile?.preferred_work_modes ?? [],
        remoteAbroad: profile?.open_to_remote_abroad ?? true,
      }}
      fromCv={fromCv}
      categories={CATEGORIES.filter((c) => c !== "other_tech").map((c) => ({ value: c, label: dict.category[c] }))}
      seniorities={SENIORITIES.map((s) => ({ value: s, label: dict.seniority[s] }))}
      cities={CITIES}
      workModes={WORK_MODES.map((mode) => ({ value: mode, label: dict.workMode[mode] }))}
      labels={dict.settings}
    />
  );
}

const USAGE_ORDER: UsageKind[] = ["review", "match", "tailor", "cover_letter", "letter_rewrite", "ats_check"];

/** How much the person used their own OpenAI key this month (cost is on their OpenAI dashboard). */
async function AiUsage({ dict }: { dict: Dictionary }) {
  const user = await getCurrentUser();
  if (!user) return null;
  const usage = await monthlyUsage(user.id);
  const text = dict.settings.usage;
  const rows = USAGE_ORDER.filter((kind) => usage[kind]);
  return (
    <section className="ai-card space-y-4 p-5 sm:p-6">
      <h2 className="section-title flex items-center gap-2">
        <Sparkles aria-hidden className="size-4 text-violet-300" />
        {text.title}
      </h2>
      {rows.length ? (
        <dl className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-3">
          {rows.map((kind) => (
            <div key={kind} className="rounded-lg bg-raised px-3 py-2.5">
              <dt className="text-xs text-fg-subtle">{text.kinds[kind]}</dt>
              <dd className="font-mono text-lg font-medium tabular-nums text-fg">{usage[kind]}</dd>
            </div>
          ))}
        </dl>
      ) : (
        <p className="text-sm text-fg-muted">{text.none}</p>
      )}
      <p className="text-xs text-fg-subtle">
        {text.cost}{" "}
        <a href="https://platform.openai.com/usage" target="_blank" rel="noopener noreferrer" className="link inline-flex items-center gap-1">
          platform.openai.com/usage
          <ExternalLink aria-hidden className="size-3" />
        </a>
      </p>
    </section>
  );
}
