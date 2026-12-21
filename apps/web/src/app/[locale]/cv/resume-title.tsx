"use client";

import Link from "next/link";
import { useState, useTransition, type SubmitEvent } from "react";
import { Check, LoaderCircle, Pencil, X } from "lucide-react";
import { useErrorTexts } from "@/components/error-card";
import { ErrorNotice } from "@/components/error-notice";
import { attempt } from "@/lib/attempt";
import { renameResume } from "./actions";

type Labels = { button: string; label: string; save: string; cancel: string };

const iconButton =
  "relative z-10 inline-flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-md text-fg-subtle transition-colors hover:bg-white/[0.06] hover:text-fg focus-visible:outline-2 focus-visible:outline-brand-400 disabled:cursor-wait disabled:opacity-60";

/**
 * A CV's name with a pencil that turns it into a field. In the CV list (`href`) the name links to the CV
 * and the link covers the whole card; on the CV's own page it is the heading.
 */
export function ResumeTitle({
  resumeId,
  title,
  fallback,
  href,
  labels,
}: {
  resumeId: string;
  title: string | null;
  /** Shown for a CV without a name */
  fallback: string;
  href?: string;
  labels: Labels;
}) {
  const texts = useErrorTexts();
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const close = () => {
    setEditing(false);
    setError(null);
  };

  if (editing) {
    const save = (event: SubmitEvent<HTMLFormElement>) => {
      event.preventDefault();
      const name = String(new FormData(event.currentTarget).get("title") ?? "");
      startTransition(async () => {
        const result = await attempt(() => renameResume({ resumeId, title: name }));
        // In a transition of its own, so the field goes away together with the old name
        if (result && "ok" in result) startTransition(close);
        else setError(result ? texts.failed : texts.connection);
      });
    };
    return (
      <form
        onSubmit={save}
        onKeyDown={(event) => {
          if (event.key === "Escape") close();
        }}
        className="relative z-10 space-y-2"
      >
        <div className="flex max-w-lg items-center gap-1">
          <input
            name="title"
            defaultValue={title ?? ""}
            placeholder={fallback}
            aria-label={labels.label}
            maxLength={120}
            autoFocus
            className="field min-h-9 min-w-0 flex-1 px-2.5 py-1 text-sm"
          />
          <button type="submit" disabled={pending} title={labels.save} aria-label={labels.save} className={`${iconButton} text-emerald-300 hover:text-emerald-200`}>
            {pending ? <LoaderCircle aria-hidden className="size-4 animate-spin" /> : <Check aria-hidden className="size-4" />}
          </button>
          <button type="button" onClick={close} disabled={pending} title={labels.cancel} aria-label={labels.cancel} className={iconButton}>
            <X aria-hidden className="size-4" />
          </button>
        </div>
        {error && <ErrorNotice>{error}</ErrorNotice>}
      </form>
    );
  }

  const name = title || fallback;
  return (
    <div className="flex min-w-0 items-center gap-1">
      {href ? (
        <Link
          href={href}
          className="line-clamp-2 min-w-0 font-medium text-fg outline-none [overflow-wrap:anywhere] after:absolute after:inset-0 after:rounded-xl group-hover:text-brand-300"
        >
          {name}
        </Link>
      ) : (
        <h1 className="page-title min-w-0 [overflow-wrap:anywhere]">{name}</h1>
      )}
      <button type="button" onClick={() => setEditing(true)} title={labels.button} aria-label={`${labels.button}: ${name}`} className={iconButton}>
        <Pencil aria-hidden className="size-3.5" />
      </button>
    </div>
  );
}
