"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { createContext, use, type ReactNode } from "react";
import { ChevronRight, House, RotateCw, TriangleAlert } from "lucide-react";
import { ErrorDetail } from "@/components/error-notice";
import { IconTile } from "@/components/ui";
import type { Dictionary } from "@/i18n";
import { fill } from "@/i18n/fill";

type ErrorTexts = Dictionary["errors"];

const Texts = createContext<ErrorTexts | null>(null);

/** Gives error texts to the parts that render without the server: error boundaries and failed actions. */
export function ErrorTextsProvider({ texts, children }: { texts: ErrorTexts; children: ReactNode }) {
  return <Texts value={texts}>{children}</Texts>;
}

export function useErrorTexts(): ErrorTexts {
  const texts = use(Texts);
  if (!texts) throw new Error("useErrorTexts needs ErrorTextsProvider (the [locale] layout has it)");
  return texts;
}

/** What is shown in place of a page that failed (error.tsx): a way on, with the error itself folded away. */
export function ErrorCard({ error, retry }: { error: unknown; retry: () => void }) {
  const texts = useErrorTexts();
  const { locale } = useParams<{ locale: string }>();
  const code = error instanceof Error && "digest" in error ? String(error.digest) : null;
  // A production build keeps the text of server errors from the browser: only the terminal has it, next to this code
  const detail =
    code && process.env.NODE_ENV === "production" ? fill(texts.inTerminal, { code }) : error instanceof Error ? error.message : String(error ?? "");
  return (
    <div role="alert" className="card mx-auto flex max-w-xl flex-col items-center gap-3 px-6 py-10 text-center">
      <IconTile icon={TriangleAlert} color="rose" size="lg" />
      <h1 className="mt-1 text-lg font-semibold tracking-tight text-fg">{texts.title}</h1>
      <p className="max-w-md text-sm text-fg-muted">{texts.text}</p>
      <div className="mt-2 flex flex-wrap justify-center gap-2">
        <button type="button" onClick={() => retry()} className="btn btn-primary btn-sm">
          <RotateCw aria-hidden />
          {texts.retry}
        </button>
        <Link href={`/${locale}`} className="btn btn-secondary btn-sm">
          <House aria-hidden />
          {texts.home}
        </Link>
      </div>
      {detail && (
        <details className="group mt-2 w-full min-w-0 text-left">
          <summary className="flex cursor-pointer list-none items-center justify-center gap-1 text-xs text-fg-subtle transition-colors hover:text-fg-muted [&::-webkit-details-marker]:hidden">
            <ChevronRight aria-hidden className="size-3.5 transition-transform group-open:rotate-90" />
            {texts.details}
          </summary>
          <ErrorDetail text={detail} />
        </details>
      )}
    </div>
  );
}
