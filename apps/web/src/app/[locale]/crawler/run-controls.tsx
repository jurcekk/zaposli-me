"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { startCrawl, stopCrawl, type CrawlActionResult } from "./actions";

type Labels = {
  start: string;
  starting: string;
  stop: string;
  running: string;
  errors: Record<NonNullable<CrawlActionResult>["error"], string>;
};

/** Start and stop buttons; while the crawler runs, the page refreshes itself every few seconds. */
export function RunControls({ running, canStart, labels }: { running: boolean; canStart: boolean; labels: Labels }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!running) return;
    const timer = setInterval(() => router.refresh(), 3000);
    return () => clearInterval(timer);
  }, [running, router]);

  return (
    <div className="flex flex-wrap items-center gap-3">
      {running ? (
        <>
          <span className="flex items-center gap-2 text-sm font-medium text-indigo-700">
            <span className="h-2 w-2 animate-pulse rounded-full bg-indigo-600" aria-hidden />
            {labels.running}
          </span>
          <button
            type="button"
            disabled={pending}
            onClick={() => startTransition(() => stopCrawl())}
            className="rounded-md bg-white px-3 py-1.5 text-sm font-medium text-red-700 ring-1 ring-red-200 hover:bg-red-50 disabled:opacity-60"
          >
            {labels.stop}
          </button>
        </>
      ) : (
        <button
          type="button"
          disabled={pending || !canStart}
          onClick={() =>
            startTransition(async () => {
              setError(null);
              const result = await startCrawl();
              if (result?.error) setError(labels.errors[result.error]);
            })
          }
          className="rounded-md bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {pending ? labels.starting : labels.start}
        </button>
      )}
      {error && (
        <p role="alert" className="text-sm text-red-700">
          {error}
        </p>
      )}
    </div>
  );
}
