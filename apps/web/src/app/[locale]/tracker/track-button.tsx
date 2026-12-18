"use client";

import { useState, useTransition } from "react";
import { trackJob } from "./actions";

export function TrackButton({ jobId, label, failed }: { jobId: string; label: string; failed: string }) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState(false);
  return (
    <div className="space-y-1">
      <button
        type="button"
        disabled={pending}
        onClick={() =>
          startTransition(async () => {
            const result = await trackJob({ jobId });
            setError("error" in result);
          })
        }
        className="rounded-md bg-white px-3 py-1.5 text-sm font-medium text-slate-700 ring-1 ring-slate-300 hover:bg-slate-50 disabled:opacity-60"
      >
        {label}
      </button>
      {error && (
        <p role="alert" className="text-sm text-red-700">
          {failed}
        </p>
      )}
    </div>
  );
}
