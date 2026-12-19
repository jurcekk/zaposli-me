"use client";

import { useEffect, useState, useTransition } from "react";
import { aiError, type AiDict } from "@/components/ai-previews";
import { AiOrb, useAiTask } from "@/components/ai-task";
import { ProgressBar } from "@/components/ui";
import type { AiPhase } from "@/lib/ai/events";
import type { RewritePreview } from "@/lib/ai/previews";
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
          <p className="ai-text flex-1 text-sm font-extrabold">{ai.phases[live.phase]}…</p>
          <span className="ai-text text-sm font-black tabular-nums">{Math.round(live.progress * 100)}%</span>
        </div>
        <ProgressBar value={live.progress} color="ai" size="sm" />
        <p className="whitespace-pre-line text-sm leading-relaxed text-slate-700">
          {live.text || <span className="text-slate-400 line-through decoration-violet-300">{value}</span>}
          {live.text && <span className="ml-0.5 inline-block h-4 w-1.5 animate-pulse rounded-sm bg-violet-400 align-middle" />}
        </p>
      </div>
    );
  }
  return (
    <div className={`card space-y-2 p-3 ${fresh ? "animate-pop border-violet-300" : ""}`}>
      <textarea
        value={value}
        onChange={(event) => onChange(event.target.value)}
        rows={Math.max(2, Math.ceil(value.length / 90) + value.split("\n").length - 1)}
        className="field w-full resize-y text-sm leading-relaxed"
      />
      <div className="flex flex-wrap items-center gap-2">
        <input
          value={hint}
          onChange={(event) => setHint(event.target.value)}
          placeholder={labels.hintPlaceholder}
          maxLength={500}
          className="field min-w-0 flex-1 rounded-xl px-2.5 py-1.5 text-xs"
        />
        <button type="button" disabled={disabled} onClick={() => onRewrite(hint)} className="btn btn-ai btn-sm">
          <span aria-hidden>✨</span>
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
  const [status, setStatus] = useState<string | null>(null);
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
      const result = await saveLetter({ letterId, paragraphs });
      if ("error" in result) setStatus(labels.errors[result.error]);
      else {
        setSaved(paragraphs);
        setStatus(labels.saved);
      }
    });
  const rewrite = async (index: number, hint: string) => {
    setBusy(index);
    setStatus(null);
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
  const rewriteError = rewriter.state.status === "error" ? aiError(ai, labels.errors, rewriter.state.error) : null;

  return (
    <div className="space-y-4">
      <div className="card sticky top-16 z-10 flex flex-wrap items-center gap-3 bg-white/95 p-3 backdrop-blur lg:top-2">
        <button type="button" onClick={save} disabled={saving || !dirty || busy !== null} className="btn btn-primary btn-sm">
          💾 {saving ? labels.saving : labels.save}
        </button>
        <span role="status" className={`text-sm font-bold ${dirty ? "text-amber-600" : "text-slate-500"}`}>
          {dirty ? labels.unsaved : status}
        </span>
        <span className="ml-auto chip bg-slate-100 text-slate-600">{labels.words.replace("{count}", String(words))}</span>
        <button
          type="button"
          onClick={async () => {
            await navigator.clipboard.writeText(text);
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
          }}
          className="btn btn-secondary btn-sm"
        >
          {copied ? `✅ ${labels.copied}` : `📋 ${labels.copy}`}
        </button>
        {dirty ? (
          <span title={labels.saveFirst} aria-disabled className="btn btn-secondary btn-sm cursor-not-allowed opacity-50">
            ⬇️ {labels.download}
          </span>
        ) : (
          <a href={exportHref} className="btn btn-secondary btn-sm">
            ⬇️ {labels.download}
          </a>
        )}
      </div>
      {rewriteError && (
        <p role="alert" className="rounded-2xl border-2 border-rose-200 bg-rose-50 px-4 py-3 text-sm font-bold text-rose-700">
          {rewriteError}
        </p>
      )}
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
