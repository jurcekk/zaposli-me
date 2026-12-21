"use client";

import { useEffect, useState, useTransition } from "react";
import { Check, Copy, Download, LoaderCircle, Save, Sparkles } from "lucide-react";
import { aiError, type AiDict } from "@/components/ai-previews";
import { AiOrb, useAiTask } from "@/components/ai-task";
import { ErrorNotice } from "@/components/error-notice";
import { ProgressBar } from "@/components/ui";
import type { AiPhase } from "@/lib/ai/events";
import type { RewritePreview } from "@/lib/ai/previews";
import { attempt } from "@/lib/attempt";
import { saveLetter, type LetterError } from "../actions";

type Labels = {
  save: string;
  saving: string;
  saved: string;
  unsaved: string;
  saveFirst: string;
  rewrite: string;
  hintPlaceholder: string;
  copy: string;
  copied: string;
  download: string;
  words: string;
  errors: Record<LetterError, string>;
};

type Live = { phase: AiPhase; progress: number; text: string };

function Paragraph({
  value,
  onChange,
  onRewrite,
  live,
  disabled,
  fresh,
  labels,
  ai,
}: {
  value: string;
  onChange: (value: string) => void;
  onRewrite: (hint: string) => void;
  /** Set while the AI rewrites this paragraph */
  live: Live | null;
  disabled: boolean;
  /** Just rewritten: flash once */
  fresh: boolean;
  labels: Labels;
  ai: AiDict;
}) {
  const [hint, setHint] = useState("");
  if (live) {
    return (
      <div className="ai-card space-y-3 p-4" role="status" aria-live="polite">
        <div className="flex items-center gap-3">
          <AiOrb size="sm" />
          <p className="ai-text flex-1 text-sm font-medium">{ai.phases[live.phase]}…</p>
          <span className="font-mono text-sm tabular-nums text-fg">{Math.round(live.progress * 100)}%</span>
        </div>
        <ProgressBar value={live.progress} color="ai" size="sm" />
        <p className="whitespace-pre-line text-sm leading-relaxed text-fg">
          {live.text || <span className="text-fg-subtle line-through decoration-violet-300/60">{value}</span>}
          {live.text && <span className="ml-0.5 inline-block h-4 w-1.5 animate-pulse rounded-sm bg-violet-300 align-middle" />}
        </p>
      </div>
    );
  }
  return (
    <div className={`card space-y-2 p-3 transition-colors ${fresh ? "animate-pop border-violet-400/50" : ""}`}>
      <textarea
        value={value}
        onChange={(event) => onChange(event.target.value)}
        rows={Math.max(2, Math.ceil(value.length / 90) + value.split("\n").length - 1)}
        maxLength={4000}
        className="field w-full resize-y text-sm leading-relaxed"
      />
      <div className="flex flex-wrap items-center gap-2">
        <input
          value={hint}
          onChange={(event) => setHint(event.target.value)}
          placeholder={labels.hintPlaceholder}
          maxLength={500}
          className="field min-h-8 min-w-0 flex-1 px-2.5 py-1.5 text-xs"
        />
        <button type="button" disabled={disabled} onClick={() => onRewrite(hint)} className="btn btn-ai btn-sm">
          <Sparkles aria-hidden />
          {labels.rewrite}
        </button>
      </div>
    </div>
  );
}

export function LetterEditor({
  letterId,
  exportHref,
  initial,
  labels,
  ai,
}: {
  letterId: string;
  exportHref: string;
  initial: string[];
  labels: Labels;
  ai: AiDict;
}) {
  const [paragraphs, setParagraphs] = useState(initial);
  const [saved, setSaved] = useState(initial);
  const [justSaved, setJustSaved] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [busy, setBusy] = useState<number | null>(null);
  const [fresh, setFresh] = useState<number | null>(null);
  const [saving, startTransition] = useTransition();
  const [copied, setCopied] = useState(false);
  const rewriter = useAiTask<{ paragraph: string }, RewritePreview>("letter-rewrite");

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
      const result = await attempt(() => saveLetter({ letterId, paragraphs }));
      if (result && "ok" in result) {
        setSaved(paragraphs);
        setJustSaved(true);
        setSaveError(null);
      } else setSaveError(result ? labels.errors[result.error] : ai.errors.connection);
    });
  const rewrite = async (index: number, hint: string) => {
    setBusy(index);
    setJustSaved(false);
    const result = await rewriter.run({ letterId, paragraphs, index, hint });
    setBusy(null);
    if (!result) return;
    update(index, result.paragraph);
    setFresh(index);
    setTimeout(() => setFresh(null), 1200);
  };

  const live: Live | null =
    rewriter.state.status === "running"
      ? { phase: rewriter.state.phase, progress: rewriter.state.progress, text: rewriter.state.partial?.paragraph ?? "" }
      : null;
  const error = saveError ?? (rewriter.state.status === "error" ? aiError(ai, labels.errors, rewriter.state.error) : null);

  return (
    <div className="space-y-4">
      <div className="sticky top-[4.25rem] z-20 flex flex-wrap items-center gap-3 rounded-xl border border-line bg-surface/90 p-3 shadow-lg shadow-black/30 backdrop-blur-md">
        <button type="button" onClick={save} disabled={saving || !dirty || busy !== null} className="btn btn-primary btn-sm">
          {saving ? <LoaderCircle aria-hidden className="animate-spin" /> : <Save aria-hidden />}
          {saving ? labels.saving : labels.save}
        </button>
        <span role="status" className={`flex items-center gap-1.5 text-sm ${dirty ? "text-amber-300" : "text-fg-muted"}`}>
          {dirty && <span aria-hidden className="size-1.5 rounded-full bg-amber-400" />}
          {dirty ? labels.unsaved : justSaved && labels.saved}
        </span>
        <span className="chip ml-auto font-mono tabular-nums">{labels.words.replace("{count}", String(words))}</span>
        <button
          type="button"
          onClick={async () => {
            await navigator.clipboard.writeText(text);
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
          }}
          className="btn btn-secondary btn-sm"
        >
          {copied ? <Check aria-hidden className="text-emerald-400" /> : <Copy aria-hidden />}
          {copied ? labels.copied : labels.copy}
        </button>
        {dirty ? (
          <span title={labels.saveFirst} aria-disabled="true" className="btn btn-secondary btn-sm cursor-not-allowed opacity-50">
            <Download aria-hidden />
            {labels.download}
          </span>
        ) : (
          <a href={exportHref} className="btn btn-secondary btn-sm">
            <Download aria-hidden />
            {labels.download}
          </a>
        )}
      </div>
      {error && <ErrorNotice>{error}</ErrorNotice>}
      <div className="space-y-3">
        {paragraphs.map((paragraph, index) => (
          <Paragraph
            key={index}
            value={paragraph}
            onChange={(value) => update(index, value)}
            onRewrite={(hint) => rewrite(index, hint)}
            live={busy === index ? (live ?? { phase: "working", progress: 0, text: "" }) : null}
            disabled={busy !== null}
            fresh={fresh === index}
            labels={labels}
            ai={ai}
          />
        ))}
      </div>
    </div>
  );
}
