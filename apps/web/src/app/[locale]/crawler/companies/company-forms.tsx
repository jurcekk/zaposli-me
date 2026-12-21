"use client";

import { useState, useTransition, type SubmitEvent } from "react";
import { CircleCheck } from "lucide-react";
import { useErrorTexts } from "@/components/error-card";
import { ErrorNotice } from "@/components/error-notice";
import { attempt } from "@/lib/attempt";
import { addCompany, updateCompanyLinks, type CompanyError } from "./actions";

type Labels = {
  name: string;
  website: string;
  careersUrl: string;
  submit: string;
  saved: string;
  errors: Record<CompanyError, string>;
};

const input = "field min-h-9 py-1.5 text-sm";

/** Submits a company form and keeps what was typed when it is refused. */
function useCompanyForm(action: typeof addCompany, labels: Labels, onSaved?: (form: HTMLFormElement) => void) {
  const texts = useErrorTexts();
  const [pending, startTransition] = useTransition();
  const [result, setResult] = useState<{ error: string } | { ok: true } | null>(null);
  const onSubmit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    startTransition(async () => {
      const answer = await attempt(() => action(new FormData(form)));
      if (answer && "ok" in answer) onSaved?.(form);
      setResult(answer ? ("error" in answer ? { error: labels.errors[answer.error] } : answer) : { error: texts.connection });
    });
  };
  const outcome = !pending && result && (
    "error" in result ? (
      <ErrorNotice className="col-span-full">{result.error}</ErrorNotice>
    ) : (
      <p role="status" className="col-span-full flex items-center gap-1.5 text-sm text-emerald-300">
        <CircleCheck aria-hidden className="size-4" />
        {labels.saved}
      </p>
    )
  );
  return { onSubmit, pending, outcome };
}

export function CompanyLinksForm({ id, website, careersUrl, labels }: { id: string; website: string; careersUrl: string; labels: Labels }) {
  const { onSubmit, pending, outcome } = useCompanyForm(updateCompanyLinks, labels);
  return (
    <form onSubmit={onSubmit} className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-[1fr_1fr_auto]">
      <input type="hidden" name="id" value={id} />
      <input name="website" defaultValue={website} placeholder={labels.website} aria-label={labels.website} className={input} />
      <input name="careers_url" defaultValue={careersUrl} placeholder={labels.careersUrl} aria-label={labels.careersUrl} className={input} />
      <button type="submit" disabled={pending} className="btn btn-primary btn-sm">
        {labels.submit}
      </button>
      {outcome}
    </form>
  );
}

export function AddCompanyForm({ labels }: { labels: Labels }) {
  const { onSubmit, pending, outcome } = useCompanyForm(addCompany, labels, (form) => form.reset());
  return (
    <form onSubmit={onSubmit} className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-[1fr_1fr_1fr_auto]">
      <input name="name" required minLength={2} maxLength={120} placeholder={labels.name} aria-label={labels.name} className={input} />
      <input name="website" placeholder={labels.website} aria-label={labels.website} className={input} />
      <input name="careers_url" placeholder={labels.careersUrl} aria-label={labels.careersUrl} className={input} />
      <button type="submit" disabled={pending} className="btn btn-primary btn-sm">
        {labels.submit}
      </button>
      {outcome}
    </form>
  );
}
