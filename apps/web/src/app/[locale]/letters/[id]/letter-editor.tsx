"use client";

import { useEffect, useState, useTransition } from "react";
import { rewriteLetterParagraph, saveLetter, type LetterError } from "../actions";

type Labels = {
  save: string;
  saving: string;
  saved: string;
  unsaved: string;
  saveFirst: string;
  rewrite: string;
  rewriting: string;
  hintPlaceholder: string;
  copy: string;
  copied: string;
  download: string;
  words: string;
  errors: Record<LetterError, string>;
};

function Paragraph({
  value,
  onChange,
  onRewrite,
  rewriting,
  labels,
}: {
  value: string;
  onChange: (value: string) => void;
  onRewrite: (hint: string) => void;
  rewriting: boolean;
  labels: Labels;
}) {
  const [hint, setHint] = useState("");
  return (
    <div className="space-y-2 rounded-lg border border-slate-200 bg-white p-3">
      <textarea
        value={value}
        onChange={(event) => onChange(event.target.value)}
        rows={Math.max(2, Math.ceil(value.length / 90) + value.split("\n").length - 1)}
        className="w-full resize-y rounded-md border border-slate-200 px-3 py-2 text-sm leading-relaxed focus:border-indigo-400 focus:outline-none"
      />
      <div className="flex flex-wrap items-center gap-2">
        <input
          value={hint}
          onChange={(event) => setHint(event.target.value)}
          placeholder={labels.hintPlaceholder}
          maxLength={500}
          className="min-w-0 flex-1 rounded-md border border-slate-200 px-2 py-1 text-xs"
        />
        <button
          type="button"
          disabled={rewriting}
          onClick={() => onRewrite(hint)}
          className="rounded-md px-2 py-1 text-xs font-medium text-indigo-700 ring-1 ring-indigo-200 hover:bg-indigo-50 disabled:opacity-60"
        >
          {rewriting ? labels.rewriting : labels.rewrite}
        </button>
      </div>
    </div>
  );
}

export function LetterEditor({ letterId, exportHref, initial, labels }: { letterId: string; exportHref: string; initial: string[]; labels: Labels }) {
  const [paragraphs, setParagraphs] = useState(initial);
  const [saved, setSaved] = useState(initial);
  const [status, setStatus] = useState<string | null>(null);
  const [busy, setBusy] = useState<number | null>(null);
  const [pending, startTransition] = useTransition();
  const [copied, setCopied] = useState(false);

  const dirty = JSON.stringify(paragraphs) !== JSON.stringify(saved);
  const text = paragraphs.map((paragraph) => paragraph.trim()).filter(Boolean).join("\n\n");
  const words = text.split(/\s+/).filter(Boolean).length;

  useEffect(() => {
    if (!dirty) return;
    const onLeave = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", onLeave);
    return () => window.removeEventListener("beforeunload", onLeave);
  }, [dirty]);

  const update = (index: number, value: string) => setParagraphs((current) => current.map((p, i) => (i === index ? value : p)));
  const save = () =>
    startTransition(async () => {
      const result = await saveLetter({ letterId, paragraphs });
      if ("error" in result) setStatus(labels.errors[result.error]);
      else {
        setSaved(paragraphs);
        setStatus(labels.saved);
      }
    });
  const rewrite = (index: number, hint: string) => {
    setBusy(index);
    startTransition(async () => {
      const result = await rewriteLetterParagraph({ letterId, paragraphs, index, hint });
      setBusy(null);
      if ("error" in result) setStatus(labels.errors[result.error]);
      else update(index, result.paragraph);
    });
  };

  return (
    <div className="space-y-4">
      <div className="sticky top-0 z-10 flex flex-wrap items-center gap-3 rounded-lg border border-slate-200 bg-white/95 p-3 backdrop-blur">
        <button
          type="button"
          onClick={save}
          disabled={pending || !dirty}
          className="rounded-md bg-indigo-600 px-4 py-1.5 text-sm font-medium text-white hover:bg-indigo-500 disabled:opacity-50"
        >
          {pending && busy === null ? labels.saving : labels.save}
        </button>
        <span role="status" className={`text-sm ${dirty ? "text-amber-700" : "text-slate-500"}`}>
          {dirty ? labels.unsaved : status}
        </span>
        <span className="ml-auto text-xs text-slate-500">{labels.words.replace("{count}", String(words))}</span>
        <button
          type="button"
          onClick={async () => {
            await navigator.clipboard.writeText(text);
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
          }}
          className="rounded-md bg-white px-3 py-1.5 text-sm text-slate-700 ring-1 ring-slate-300 hover:bg-slate-50"
        >
          {copied ? labels.copied : labels.copy}
        </button>
        {dirty ? (
          <span title={labels.saveFirst} aria-disabled className="cursor-not-allowed rounded-md px-3 py-1.5 text-sm text-slate-400 ring-1 ring-slate-200">
            {labels.download}
          </span>
        ) : (
          <a href={exportHref} className="rounded-md bg-white px-3 py-1.5 text-sm text-slate-700 ring-1 ring-slate-300 hover:bg-slate-50">
            {labels.download}
          </a>
        )}
      </div>
      <div className="space-y-3">
        {paragraphs.map((paragraph, index) => (
          <Paragraph
            key={index}
            value={paragraph}
            onChange={(value) => update(index, value)}
            onRewrite={(hint) => rewrite(index, hint)}
            rewriting={busy === index}
            labels={labels}
          />
        ))}
      </div>
    </div>
  );
}
