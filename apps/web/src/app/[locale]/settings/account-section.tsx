"use client";

import { useActionState, useState } from "react";
import type { Locale } from "@/i18n/config";
import { deleteAccount } from "./actions";

type Labels = {
  title: string;
  exportTitle: string;
  exportText: string;
  exportButton: string;
  deleteTitle: string;
  deleteText: string;
  deletePrompt: string;
  deleteWord: string;
  deleteButton: string;
  deleteConfirmError: string;
  deleteError: string;
};

export function AccountSection({ locale, labels }: { locale: Locale; labels: Labels }) {
  const [state, action, pending] = useActionState(deleteAccount, null);
  const [typed, setTyped] = useState("");
  return (
    <section className="space-y-4 rounded-lg border border-slate-200 bg-white p-6">
      <h2 className="text-lg font-semibold">{labels.title}</h2>
      <div className="space-y-2">
        <h3 className="font-medium">{labels.exportTitle}</h3>
        <p className="text-sm text-slate-600">{labels.exportText}</p>
        <a href="/api/account/export" download className="inline-block rounded-md bg-white px-3 py-1.5 text-sm font-medium text-slate-700 ring-1 ring-slate-300 hover:bg-slate-50">
          {labels.exportButton}
        </a>
      </div>
      <form action={action} className="space-y-2 border-t border-slate-100 pt-4">
        <h3 className="font-medium text-red-800">{labels.deleteTitle}</h3>
        <p className="text-sm text-slate-600">{labels.deleteText}</p>
        <input type="hidden" name="locale" value={locale} />
        <label className="block space-y-1 text-sm">
          <span>{labels.deletePrompt}</span>
          <input
            name="confirm"
            value={typed}
            onChange={(event) => setTyped(event.target.value)}
            autoComplete="off"
            placeholder={labels.deleteWord}
            className="block w-48 rounded-md border border-slate-300 px-3 py-1.5"
          />
        </label>
        <button
          type="submit"
          disabled={pending || typed.trim().toUpperCase() !== labels.deleteWord}
          className="rounded-md bg-red-700 px-3 py-1.5 text-sm font-medium text-white hover:bg-red-600 disabled:opacity-50"
        >
          {labels.deleteButton}
        </button>
        {state && (
          <p role="alert" className="text-sm text-red-700">
            {state.status === "confirm" ? labels.deleteConfirmError : labels.deleteError}
          </p>
        )}
      </form>
    </section>
  );
}
