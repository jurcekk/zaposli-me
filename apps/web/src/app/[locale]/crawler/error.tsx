"use client"; // Error boundaries must be Client Components

import { useEffect } from "react";
import { useParams } from "next/navigation";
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
    <div role="alert" className="rounded-3xl border-2 border-rose-200 bg-rose-50 p-6 text-sm text-rose-900">
      <h2 className="flex items-center gap-2 text-lg font-black">
        <span aria-hidden>😬</span>
        {text.title}
      </h2>
      <p className="mt-1">{text.text}</p>
      <button
        type="button"
        onClick={() => retry()}
        className="btn btn-secondary btn-sm mt-4"
      >
        {text.retry}
      </button>
    </div>
  );
}
