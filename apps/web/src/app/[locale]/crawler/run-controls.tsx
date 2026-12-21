"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { LoaderCircle, Play, Square } from "lucide-react";
import { useErrorTexts } from "@/components/error-card";
import { ErrorNotice } from "@/components/error-notice";
import { CheckChip } from "@/components/ui";
import { attempt } from "@/lib/attempt";
import type { JobSource } from "@/lib/crawler";
import { startCrawl, stopCrawl, type CrawlError } from "./actions";

type Labels = {
  choose: { title: string; hint: string };
  start: string;
  starting: string;
  stop: string;
  running: string;
  errors: Record<CrawlError, string>;
};

/**
 * Which sources to read, and the start and stop buttons. While the crawler runs, the page refreshes itself
 * every few seconds.
 */
export function RunControls({
  running,
  canStart,
  sources,
  initial,
  labels,
}: {
  running: boolean;
  canStart: boolean;
  sources: { value: JobSource; label: string }[];
  /** The sources chosen last time */
  initial: JobSource[];
  labels: Labels;
}) {
  const router = useRouter();
  const texts = useErrorTexts();
  const [pending, startTransition] = useTransition();
  const [chosen, setChosen] = useState(initial);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!running) return;
    const timer = setInterval(() => router.refresh(), 3000);
    return () => clearInterval(timer);
  }, [running, router]);

  const toggle = (source: JobSource) =>
    setChosen((current) => (current.includes(source) ? current.filter((other) => other !== source) : [...current, source]));
  const start = () =>
    startTransition(async () => {
      setError(null);
      const result = await attempt(() => startCrawl(chosen));
      if (!result) setError(texts.connection);
      else if (result.error) setError(labels.errors[result.error]);
    });
  const stop = () =>
    startTransition(async () => {
      setError((await attempt(stopCrawl)) ? null : texts.connection);
    });

  return (
    <div className="space-y-4">
      <fieldset disabled={running || pending} className="min-w-0 space-y-2">
        <legend className="mb-2 text-sm font-medium text-fg">{labels.choose.title}</legend>
        <div className="flex flex-wrap gap-2">
          {sources.map(({ value, label }) => (
            <CheckChip key={value} label={label} checked={chosen.includes(value)} onChange={() => toggle(value)} />
          ))}
        </div>
        <p className="text-xs text-fg-subtle">{labels.choose.hint}</p>
      </fieldset>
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
            <button type="button" disabled={pending} onClick={stop} className="btn btn-danger btn-sm">
              <Square aria-hidden className="fill-current" />
              {labels.stop}
            </button>
          </>
        ) : (
          <>
            <button type="button" disabled={pending || !canStart || !chosen.length} onClick={start} className="btn btn-primary">
              {pending ? <LoaderCircle aria-hidden className="animate-spin" /> : <Play aria-hidden className="fill-current" />}
              {pending ? labels.starting : labels.start}
            </button>
            {!chosen.length && <p className="text-sm text-amber-300">{labels.errors.no_sources}</p>}
          </>
        )}
      </div>
      {error && <ErrorNotice>{error}</ErrorNotice>}
    </div>
  );
}
