"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import type { Locale } from "@/i18n/config";
import { tailorForJob, type TailorError } from "./actions";

export function TailorButton({
  jobId,
  locale,
  labels,
}: {
  jobId: string;
  locale: Locale;
  labels: { button: string; pending: string; errors: Record<TailorError, string> };
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="space-y-1">
      <button
        type="button"
        disabled={pending}
        onClick={() =>
          startTransition(async () => {
            setError(null);
            const result = await tailorForJob({ jobId, locale });
            if ("error" in result) setError(labels.errors[result.error]);
            else router.push(`/${locale}/cv/${result.resumeId}/tailored/${result.versionId}`);
          })
        }
        className="rounded-md bg-indigo-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-indigo-500 disabled:opacity-60"
      >
        {pending ? labels.pending : labels.button}
      </button>
      {error && (
        <p role="alert" className="text-sm text-red-700">
          {error}
        </p>
      )}
    </div>
  );
}
