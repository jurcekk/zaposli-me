"use client";

import { useState, useTransition } from "react";
import { BookmarkPlus, LoaderCircle } from "lucide-react";
import { ErrorNotice } from "@/components/error-notice";
import { attempt } from "@/lib/attempt";
import { trackJob } from "./actions";

export function TrackButton({ jobId, label, failed }: { jobId: string; label: string; failed: string }) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState(false);
  return (
    <div className="space-y-2">
      <button
        type="button"
        disabled={pending}
        onClick={() =>
          startTransition(async () => {
            const result = await attempt(() => trackJob({ jobId }));
            setError(!result || "error" in result);
          })
        }
        className="btn btn-secondary"
      >
        {pending ? <LoaderCircle aria-hidden className="animate-spin" /> : <BookmarkPlus aria-hidden />}
        {label}
      </button>
      {error && <ErrorNotice>{failed}</ErrorNotice>}
    </div>
  );
}
