"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { LoaderCircle, Play, Square } from "lucide-react";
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
          <span className="flex items-center gap-2 text-sm font-medium text-brand-300">
            <span className="relative flex size-2.5" aria-hidden>
              <span className="absolute inset-0 animate-ping rounded-full bg-brand-400/70" />
              <span className="relative size-2.5 rounded-full bg-brand-400" />
            </span>
            {labels.running}
          </span>
          <button
            type="button"
            disabled={pending}
            onClick={() => startTransition(() => stopCrawl())}
            className="btn btn-danger btn-sm"
          >
            <Square aria-hidden className="fill-current" />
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
          className="btn btn-primary"
        >
          {pending ? <LoaderCircle aria-hidden className="animate-spin" /> : <Play aria-hidden className="fill-current" />}
          {pending ? labels.starting : labels.start}
        </button>
      )}
      {error && (
        <p role="alert" className="text-sm text-rose-300">
          {error}
        </p>
      )}
    </div>
  );
}
