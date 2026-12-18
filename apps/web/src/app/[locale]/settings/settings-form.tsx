"use client";

import { useActionState } from "react";
import { saveSettings, type SettingsState } from "./actions";

export type SettingsValues = {
  cities: string[];
  workModes: string[];
  remoteAbroad: boolean;
  digest: "off" | "daily" | "weekly";
};

type Labels = {
  matching: string;
  matchingHint: string;
  cities: string;
  citiesHint: string;
  workModes: string;
  workModesHint: string;
  remoteAbroad: string;
  email: string;
  digest: string;
  digestHint: string;
  digestOptions: Record<SettingsValues["digest"], string>;
  save: string;
  saving: string;
  saved: string;
  failed: string;
};

function Check({ name, value, label, checked }: { name: string; value?: string; label: string; checked: boolean }) {
  return (
    <label className="flex items-center gap-2 text-sm text-slate-700">
      <input type="checkbox" name={name} value={value} defaultChecked={checked} className="h-4 w-4 rounded border-slate-300" />
      {label}
    </label>
  );
}

export function SettingsForm({
  values,
  cities,
  workModes,
  labels,
}: {
  values: SettingsValues;
  cities: readonly string[];
  workModes: { value: string; label: string }[];
  labels: Labels;
}) {
  const [state, action, pending] = useActionState<SettingsState, FormData>(saveSettings, null);
  return (
    <form action={action} className="space-y-6">
      <section className="space-y-4 rounded-lg border border-slate-200 bg-white p-6">
        <div>
          <h2 className="font-semibold">{labels.matching}</h2>
          <p className="text-sm text-slate-500">{labels.matchingHint}</p>
        </div>
        <fieldset className="space-y-2">
          <legend className="text-sm font-medium">{labels.cities}</legend>
          <p className="text-xs text-slate-500">{labels.citiesHint}</p>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {cities.map((city) => (
              <Check key={city} name="cities" value={city} label={city} checked={values.cities.includes(city)} />
            ))}
          </div>
        </fieldset>
        <fieldset className="space-y-2">
          <legend className="text-sm font-medium">{labels.workModes}</legend>
          <p className="text-xs text-slate-500">{labels.workModesHint}</p>
          <div className="flex flex-wrap gap-4">
            {workModes.map((mode) => (
              <Check key={mode.value} name="workModes" value={mode.value} label={mode.label} checked={values.workModes.includes(mode.value)} />
            ))}
          </div>
        </fieldset>
        <Check name="remoteAbroad" label={labels.remoteAbroad} checked={values.remoteAbroad} />
      </section>

      <section className="space-y-3 rounded-lg border border-slate-200 bg-white p-6">
        <h2 className="font-semibold">{labels.email}</h2>
        <label className="block space-y-1 text-sm">
          <span className="font-medium">{labels.digest}</span>
          <select name="digest" defaultValue={values.digest} className="block w-full max-w-xs rounded-md border border-slate-300 px-3 py-2">
            {(Object.keys(labels.digestOptions) as SettingsValues["digest"][]).map((option) => (
              <option key={option} value={option}>
                {labels.digestOptions[option]}
              </option>
            ))}
          </select>
        </label>
        <p className="text-xs text-slate-500">{labels.digestHint}</p>
      </section>

      <div className="flex items-center gap-3">
        <button
          type="submit"
          disabled={pending}
          className="rounded-md bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-500 disabled:opacity-60"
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
