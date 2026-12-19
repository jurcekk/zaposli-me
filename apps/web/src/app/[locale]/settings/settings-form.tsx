"use client";

import { useActionState } from "react";
import { CircleAlert, CircleCheck, LoaderCircle, Save } from "lucide-react";
import { saveSettings, type SettingsState } from "./actions";

export type SettingsValues = {
  role: string;
  categories: string[];
  seniority: string;
  cities: string[];
  workModes: string[];
  remoteAbroad: boolean;
};

type Option = { value: string; label: string };

type Labels = {
  target: string;
  targetHint: string;
  fromCv: string;
  role: string;
  rolePlaceholder: string;
  categories: string;
  categoriesHint: string;
  seniority: string;
  anySeniority: string;
  matching: string;
  matchingHint: string;
  cities: string;
  citiesHint: string;
  workModes: string;
  workModesHint: string;
  remoteAbroad: string;
  save: string;
  saving: string;
  saved: string;
  failed: string;
};

function Check({ name, value, label, checked }: { name: string; value?: string; label: string; checked: boolean }) {
  return (
    <label className="flex min-h-10 cursor-pointer items-center gap-2.5 rounded-lg border border-line px-3 py-2 text-sm text-fg-muted transition-colors hover:border-line-strong hover:text-fg has-[:checked]:border-brand-400/40 has-[:checked]:bg-brand-500/[0.08] has-[:checked]:text-fg has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-brand-400">
      <input type="checkbox" name={name} value={value} defaultChecked={checked} className="check" />
      {label}
    </label>
  );
}

export function SettingsForm({
  values,
  fromCv,
  categories,
  seniorities,
  cities,
  workModes,
  labels,
}: {
  values: SettingsValues;
  /** The position the CV suggests, while none is set here */
  fromCv: string | null;
  categories: Option[];
  seniorities: Option[];
  cities: readonly string[];
  workModes: Option[];
  labels: Labels;
}) {
  const [state, action, pending] = useActionState<SettingsState, FormData>(saveSettings, null);
  return (
    <form action={action} className="space-y-6">
      <section id="target" className="card scroll-mt-20 space-y-5 p-5 sm:p-6">
        <div className="space-y-1">
          <h2 className="section-title">{labels.target}</h2>
          <p className="text-sm text-fg-muted">{labels.targetHint}</p>
          {fromCv && (
            <p className="mt-3 rounded-lg border border-brand-400/25 bg-brand-500/[0.07] px-3 py-2 text-sm text-brand-100">
              {labels.fromCv} <span className="font-medium text-fg">{fromCv}</span>
            </p>
          )}
        </div>
        <label className="block space-y-1.5 text-sm">
          <span className="font-medium text-fg">{labels.role}</span>
          <input
            name="role"
            defaultValue={values.role}
            maxLength={120}
            placeholder={labels.rolePlaceholder}
            className="field w-full"
          />
        </label>
        <fieldset className="space-y-2.5">
          <legend className="text-sm font-medium text-fg">{labels.categories}</legend>
          <p className="text-xs text-fg-subtle">{labels.categoriesHint}</p>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {categories.map((category) => (
              <Check
                key={category.value}
                name="categories"
                value={category.value}
                label={category.label}
                checked={values.categories.includes(category.value)}
              />
            ))}
          </div>
        </fieldset>
        <label className="block space-y-1.5 text-sm">
          <span className="font-medium text-fg">{labels.seniority}</span>
          <select name="seniority" defaultValue={values.seniority} className="field w-full max-w-xs">
            <option value="">{labels.anySeniority}</option>
            {seniorities.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
      </section>

      <section className="card space-y-5 p-5 sm:p-6">
        <div className="space-y-1">
          <h2 className="section-title">{labels.matching}</h2>
          <p className="text-sm text-fg-muted">{labels.matchingHint}</p>
        </div>
        <fieldset className="space-y-2.5">
          <legend className="text-sm font-medium text-fg">{labels.cities}</legend>
          <p className="text-xs text-fg-subtle">{labels.citiesHint}</p>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {cities.map((city) => (
              <Check key={city} name="cities" value={city} label={city} checked={values.cities.includes(city)} />
            ))}
          </div>
        </fieldset>
        <fieldset className="space-y-2.5">
          <legend className="text-sm font-medium text-fg">{labels.workModes}</legend>
          <p className="text-xs text-fg-subtle">{labels.workModesHint}</p>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {workModes.map((mode) => (
              <Check key={mode.value} name="workModes" value={mode.value} label={mode.label} checked={values.workModes.includes(mode.value)} />
            ))}
          </div>
        </fieldset>
        <div className="sm:max-w-sm">
          <Check name="remoteAbroad" label={labels.remoteAbroad} checked={values.remoteAbroad} />
        </div>
      </section>

      <div className="flex items-center gap-3">
        <button
          type="submit"
          disabled={pending}
          className="btn btn-primary"
        >
          {pending ? <LoaderCircle aria-hidden className="animate-spin" /> : <Save aria-hidden />}
          {pending ? labels.saving : labels.save}
        </button>
        {state && !pending && (
          <p role="status" className={`flex items-center gap-1.5 text-sm ${state.status === "saved" ? "text-emerald-300" : "text-rose-300"}`}>
            {state.status === "saved" ? <CircleCheck aria-hidden className="size-4" /> : <CircleAlert aria-hidden className="size-4" />}
            {state.status === "saved" ? labels.saved : labels.failed}
          </p>
        )}
      </div>
    </form>
  );
}
