"use client"; // Error boundaries must be Client Components

import { useEffect } from "react";
import { useParams } from "next/navigation";
import en from "@/i18n/dictionaries/en.json";
import sr from "@/i18n/dictionaries/sr.json";

// The boundary gets no props from the server, so it reads the (admin-only) strings directly.
const strings = { sr: sr.admin.error, en: en.admin.error };

export default function AdminError({ error, retry }: { error: unknown; retry: () => void }) {
  const { locale } = useParams<{ locale: string }>();
  const text = locale === "en" ? strings.en : strings.sr;

  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-6 text-sm text-red-900">
      <h2 className="font-semibold">{text.title}</h2>
      <p className="mt-1">{text.text}</p>
      <button
        type="button"
        onClick={() => retry()}
        className="mt-3 rounded-md bg-white px-3 py-1.5 font-medium text-red-900 ring-1 ring-red-300 hover:bg-red-100"
      >
        {text.retry}
      </button>
    </div>
  );
}
