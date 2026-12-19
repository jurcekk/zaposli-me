"use client"; // Error boundaries must be Client Components

import { useEffect } from "react";
import { useParams } from "next/navigation";
import { CircleAlert, RotateCw } from "lucide-react";
import en from "@/i18n/dictionaries/en.json";
import sr from "@/i18n/dictionaries/sr.json";

// The boundary gets no props from the server, so it reads its strings directly.
const strings = { sr: sr.crawler.error, en: en.crawler.error };

export default function CrawlerError({ error, retry }: { error: unknown; retry: () => void }) {
  const { locale } = useParams<{ locale: string }>();
  const text = locale === "en" ? strings.en : strings.sr;

  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div role="alert" className="rounded-xl border border-rose-400/30 bg-rose-500/[0.07] p-6 text-sm text-rose-100">
      <h2 className="flex items-center gap-2 text-base font-semibold text-fg">
        <CircleAlert aria-hidden className="size-5 text-rose-400" />
        {text.title}
      </h2>
      <p className="mt-1 text-fg-muted">{text.text}</p>
      <button type="button" onClick={() => retry()} className="btn btn-secondary btn-sm mt-4">
        <RotateCw aria-hidden />
        {text.retry}
      </button>
    </div>
  );
}
