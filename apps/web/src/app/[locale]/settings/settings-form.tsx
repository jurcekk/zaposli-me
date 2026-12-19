"use client";

import { useActionState } from "react";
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
    <label className="flex items-center gap-2 text-sm text-slate-700">
      <input type="checkbox" name={name} value={value} defaultChecked={checked} className="size-5 shrink-0 accent-brand-600" />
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
      <section id="target" className="card space-y-4 p-6">
        <div>
          <h2 className="font-bold">{labels.target}</h2>
          <p className="text-sm text-slate-500">{labels.targetHint}</p>
          {fromCv && (
            <p className="mt-2 rounded-xl bg-brand-50 px-3 py-2 text-sm text-brand-900">
              {labels.fromCv} <span className="font-semibold">{fromCv}</span>
            </p>
          )}
        </div>
        <label className="block space-y-1 text-sm">
          <span className="font-semibold">{labels.role}</span>
          <input
            name="role"
            defaultValue={values.role}
            maxLength={120}
            placeholder={labels.rolePlaceholder}
            className="field w-full"
          />
        </label>
        <fieldset className="space-y-2">
          <legend className="text-sm font-semibold">{labels.categories}</legend>
          <p className="text-xs text-slate-500">{labels.categoriesHint}</p>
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
        <label className="block space-y-1 text-sm">
          <span className="font-semibold">{labels.seniority}</span>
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

      <section className="card space-y-4 p-6">
        <div>
          <h2 className="font-bold">{labels.matching}</h2>
          <p className="text-sm text-slate-500">{labels.matchingHint}</p>
        </div>
        <fieldset className="space-y-2">
          <legend className="text-sm font-semibold">{labels.cities}</legend>
          <p className="text-xs text-slate-500">{labels.citiesHint}</p>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {cities.map((city) => (
              <Check key={city} name="cities" value={city} label={city} checked={values.cities.includes(city)} />
            ))}
          </div>
        </fieldset>
        <fieldset className="space-y-2">
          <legend className="text-sm font-semibold">{labels.workModes}</legend>
          <p className="text-xs text-slate-500">{labels.workModesHint}</p>
          <div className="flex flex-wrap gap-4">
            {workModes.map((mode) => (
              <Check key={mode.value} name="workModes" value={mode.value} label={mode.label} checked={values.workModes.includes(mode.value)} />
            ))}
          </div>
        </fieldset>
        <Check name="remoteAbroad" label={labels.remoteAbroad} checked={values.remoteAbroad} />
      </section>

      <div className="flex items-center gap-3">
        <button
          type="submit"
          disabled={pending}
          className="btn btn-primary"
        >
          {pending ? labels.saving : labels.save}
        </button>
        {state && !pending && (
          <p role="status" className={`text-sm ${state.status === "saved" ? "text-emerald-700" : "text-red-700"}`}>
            {state.status === "saved" ? labels.saved : labels.failed}
          </p>
        )}
      </div>
    </form>
  );
}
