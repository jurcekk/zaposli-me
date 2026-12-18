"use client";

import { useState, useTransition } from "react";
import type { Locale } from "@/i18n/config";
import { checkJobMatch, findMatches } from "./actions";

type Labels = { idle: string; pending: string; errors: Record<"auth" | "no_key" | "service" | "failed", string> };

function useMatchAction() {
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState<{ text: string; error: boolean } | null>(null);
  return { pending, message, setMessage, startTransition };
}

export function FindMatchesButton({ locale, labels, found, noneNew }: { locale: Locale; labels: Labels; found: string; noneNew: string }) {
  const { pending, message, setMessage, startTransition } = useMatchAction();
  return (
    <div className="space-y-1">
      <button
        type="button"
        disabled={pending}
        onClick={() =>
          startTransition(async () => {
            setMessage(null);
            const result = await findMatches({ locale });
            if (result && "error" in result) setMessage({ text: labels.errors[result.error], error: true });
            else if (result) setMessage({ text: result.scored ? found.replace("{count}", String(result.scored)) : noneNew, error: false });
          })
        }
        className="rounded-md bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-500 disabled:opacity-60"
      >
        {pending ? labels.pending : labels.idle}
      </button>
      {message && (
        <p role={message.error ? "alert" : "status"} className={`text-sm ${message.error ? "text-red-700" : "text-slate-600"}`}>
          {message.text}
        </p>
      )}
    </div>
  );
}

export function CheckMatchButton({ jobId, locale, labels }: { jobId: string; locale: Locale; labels: Labels }) {
  const { pending, message, setMessage, startTransition } = useMatchAction();
  return (
    <div className="space-y-1">
      <button
        type="button"
        disabled={pending}
        onClick={() =>
          startTransition(async () => {
            setMessage(null);
            const result = await checkJobMatch({ jobId, locale });
            if (result && "error" in result) setMessage({ text: labels.errors[result.error], error: true });
          })
        }
        className="rounded-md bg-indigo-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-indigo-500 disabled:opacity-60"
      >
        {pending ? labels.pending : labels.idle}
      </button>
      {message && (
        <p role="alert" className="text-sm text-red-700">
          {message.text}
        </p>
      )}
    </div>
  );
}
