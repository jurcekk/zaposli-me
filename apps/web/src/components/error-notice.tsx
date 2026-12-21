import type { ReactNode } from "react";
import { ChevronRight, CircleAlert } from "lucide-react";
import { Notice } from "@/components/ui";
import type { Dictionary } from "@/i18n";
import { errorDetail, errorKind } from "@/lib/errors";

/**
 * How the app shows errors: one short sentence in the person's language, and the technical text (if
 * there is one) folded away in a box that wraps and scrolls. A raw error never goes straight into a page,
 * where its length or unbroken lines would break the layout.
 */

/** The message of a failed action, next to the thing that failed. */
export function ErrorNotice({ children, detail, dict, className = "" }: { children: ReactNode; className?: string } & (
  | { detail?: undefined; dict?: undefined }
  | { detail: string; dict: Pick<Dictionary, "errors"> }
)) {
  return (
    <Notice tone="error" className={className}>
      <p className="[overflow-wrap:anywhere]">{children}</p>
      {detail && (
        <details className="group mt-1">
          <summary className="inline-flex cursor-pointer list-none items-center gap-1 text-xs text-rose-200/80 transition-colors hover:text-rose-100 [&::-webkit-details-marker]:hidden">
            <ChevronRight aria-hidden className="size-3.5 transition-transform group-open:rotate-90" />
            {dict.errors.details}
          </summary>
          <ErrorDetail text={detail} />
        </details>
      )}
    </Notice>
  );
}

/** A technical error kept in the database, explained by its kind; a click unfolds the text itself. */
export function StoredError({ error, dict }: { error: string; dict: Pick<Dictionary, "errors"> }) {
  return (
    <details className="group min-w-0 max-w-full">
      <summary
        title={dict.errors.details}
        className="inline-flex max-w-full cursor-pointer list-none items-start gap-1.5 text-rose-300 transition-colors hover:text-rose-200 [&::-webkit-details-marker]:hidden"
      >
        <CircleAlert aria-hidden className="mt-[0.15em] size-[1.1em] shrink-0" />
        <span>{dict.errors.kinds[errorKind(error)]}</span>
        <ChevronRight aria-hidden className="mt-[0.15em] size-[1.1em] shrink-0 opacity-70 transition-transform group-open:rotate-90" />
      </summary>
      <ErrorDetail text={error} />
    </details>
  );
}

export function ErrorDetail({ text }: { text: string }) {
  return (
    <pre className="mt-1.5 max-h-40 overflow-auto rounded-md border border-line bg-canvas p-2.5 font-mono text-xs leading-relaxed whitespace-pre-wrap text-fg-muted [overflow-wrap:anywhere]">
      {errorDetail(text)}
    </pre>
  );
}
