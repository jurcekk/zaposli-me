"use client";

import { useFormStatus } from "react-dom";
import { LoaderCircle, Star } from "lucide-react";
import { setPrimaryResume } from "./actions";

/**
 * Makes this CV the primary one. `compact` fits a row of the CV list (it sits above the row's
 * full-card link); the default fits the toolbar of the CV page.
 */
export function SetPrimaryButton({
  resumeId,
  label,
  hint,
  compact = false,
}: {
  resumeId: string;
  label: string;
  /** What the primary CV is used for, shown on hover */
  hint: string;
  compact?: boolean;
}) {
  return (
    <form action={setPrimaryResume} className={compact ? "relative z-10" : undefined}>
      <input type="hidden" name="resumeId" value={resumeId} />
      <Submit label={label} hint={hint} compact={compact} />
    </form>
  );
}

function Submit({ label, hint, compact }: { label: string; hint: string; compact: boolean }) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      title={hint}
      className={
        compact
          ? "inline-flex min-h-7 cursor-pointer items-center gap-1 whitespace-nowrap rounded-md px-2 text-xs font-medium text-fg-muted ring-1 ring-inset ring-line transition-colors hover:bg-white/[0.04] hover:text-fg hover:ring-line-strong focus-visible:outline-2 focus-visible:outline-brand-400 disabled:cursor-wait disabled:opacity-60"
          : "btn btn-secondary btn-sm"
      }
    >
      {pending ? <LoaderCircle aria-hidden className="size-3.5 animate-spin" /> : <Star aria-hidden className="size-3.5" />}
      {label}
    </button>
  );
}
