"use client";

import { useState, useTransition } from "react";
import { BookmarkPlus, LoaderCircle } from "lucide-react";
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
        className="btn btn-secondary"
      >
        {pending ? <LoaderCircle aria-hidden className="animate-spin" /> : <BookmarkPlus aria-hidden />}
        {label}
      </button>
      {error && (
        <p role="alert" className="text-sm text-rose-300">
          {failed}
        </p>
      )}
    </div>
  );
}
