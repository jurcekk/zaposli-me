"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import { Check, CircleAlert, CircleCheck, Download, Lightbulb, LoaderCircle, Plus, Save, Sparkles, TriangleAlert } from "lucide-react";
import { ResumePreview } from "@/components/resume-preview";
import type { Locale } from "@/i18n/config";
import { TEMPLATES, type DocumentLabels, type TemplateId } from "@/lib/resume/document";
import type { ResumeData } from "@/lib/resume/schema";
import { applyChanges, type TailorChange } from "@/lib/tailor/changes";
import { attempt } from "@/lib/attempt";
import { saveTailoredChoices } from "../actions";
import { FitWidth } from "@/components/fit-width";

export type TailorLabels = {
  changes: string;
  noChanges: string;
  acceptedCount: string;
  accept: string;
  kinds: Record<TailorChange["kind"], string>;
  skillsOrderReason: string;
  before: string;
  after: string;
  flagged: string;
  skillEvidence: string;
  skillMissing: string;
  save: string;
  saving: string;
  saved: string;
  unsaved: string;
  saveFirst: string;
  failed: string;
  template: string;
  templates: Record<TemplateId, string>;
  preview: string;
  downloadPdf: string;
  downloadDocx: string;
};

const fill = (template: string, values: Record<string, string | number>) =>
  template.replace(/\{(\w+)\}/g, (_, key: string) => String(values[key] ?? ""));

function Box({ tone, label, children }: { tone: "before" | "after"; label: string; children: React.ReactNode }) {
  const style =
    tone === "before"
      ? { box: "border-rose-400/20 bg-rose-500/[0.05] text-fg-muted", label: "text-rose-300" }
      : { box: "border-emerald-400/20 bg-emerald-500/[0.05] text-fg", label: "text-emerald-300" };
  return (
    <div className={`rounded-lg border p-3 ${style.box}`}>
      <p className={`eyebrow mb-1 ${style.label}`}>{label}</p>
      <p>{children}</p>
    </div>
  );
}

function Reason({ children }: { children: React.ReactNode }) {
  return (
    <p className="flex gap-1.5 text-xs text-violet-300">
      <Lightbulb aria-hidden className="size-3.5 shrink-0" />
      <span>{children}</span>
    </p>
  );
}

function ChangeBody({ change, labels }: { change: TailorChange; labels: TailorLabels }) {
  switch (change.kind) {
    case "headline":
    case "summary":
    case "bullet":
      return (
        <div className="space-y-2 text-sm">
          {change.before && (
            <Box tone="before" label={labels.before}>
              {change.before}
            </Box>
          )}
          <Box tone="after" label={labels.after}>
            {change.after}
          </Box>
          {change.reason && <Reason>{change.reason}</Reason>}
        </div>
      );
    case "skills_order":
      return (
        <div className="space-y-2 text-sm">
          <Box tone="before" label={labels.before}>
            {change.before.flatMap((group) => group.items).join(", ")}
          </Box>
          <Box tone="after" label={labels.after}>
            {change.after.flatMap((group) => group.items).join(", ")}
          </Box>
          <Reason>{labels.skillsOrderReason}</Reason>
        </div>
      );
    case "add_skill":
      return (
        <div className="space-y-2 text-sm">
          <p className="chip tone-ai">
            <Plus aria-hidden />
            {change.skill}
          </p>
          <p className={change.evidence ? "text-xs text-fg-subtle" : "text-xs font-medium text-amber-300"}>
            {change.evidence ? fill(labels.skillEvidence, { evidence: change.evidence }) : labels.skillMissing}
          </p>
        </div>
      );
  }
}

export function TailoredEditor({
  resumeId,
  versionId,
  locale,
  original,
  changes,
  initialTemplate,
  experienceNames,
  labels,
  documentLabels,
}: {
  resumeId: string;
  versionId: string;
  locale: Locale;
  original: ResumeData;
  changes: TailorChange[];
  initialTemplate: TemplateId;
  experienceNames: string[];
  labels: TailorLabels;
  documentLabels: DocumentLabels;
}) {
  const initialAccepted = useMemo(() => Object.fromEntries(changes.map((change) => [change.id, change.accepted])), [changes]);
  const [accepted, setAccepted] = useState<Record<string, boolean>>(initialAccepted);
  const [template, setTemplate] = useState<TemplateId>(initialTemplate);
  const [saved, setSaved] = useState({ accepted: initialAccepted, template: initialTemplate });
  const [status, setStatus] = useState<"idle" | "saved" | "failed">("idle");
  const [pending, startTransition] = useTransition();

  const dirty = template !== saved.template || changes.some((change) => accepted[change.id] !== saved.accepted[change.id]);
  const data = useMemo(
    () => applyChanges(original, changes.map((change) => ({ ...change, accepted: accepted[change.id] }))),
    [original, changes, accepted],
  );
  const included = changes.filter((change) => accepted[change.id]).length;

  useEffect(() => {
    if (!dirty) return;
    const onLeave = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", onLeave);
    return () => window.removeEventListener("beforeunload", onLeave);
  }, [dirty]);

  const save = () =>
    startTransition(async () => {
      const result = await attempt(() => saveTailoredChoices({ versionId, accepted, template }));
      if (!result || "error" in result) setStatus("failed");
      else {
        setSaved({ accepted, template });
        setStatus("saved");
      }
    });
  const exportHref = (format: "pdf" | "docx") => `/${locale}/cv/${resumeId}/export?format=${format}&version=${versionId}`;

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <div className="space-y-4">
        <div className="sticky top-[4.25rem] z-20 flex flex-wrap items-center gap-3 rounded-xl border border-line bg-surface/90 p-3 shadow-lg shadow-black/30 backdrop-blur-md">
          <button type="button" onClick={save} disabled={pending || !dirty} className="btn btn-primary btn-sm">
            {pending ? <LoaderCircle aria-hidden className="animate-spin" /> : <Save aria-hidden />}
            {pending ? labels.saving : labels.save}
          </button>
          <span
            role="status"
            className={`flex items-center gap-1.5 text-sm ${status === "failed" ? "text-rose-300" : dirty ? "text-amber-300" : "text-emerald-300"}`}
          >
            {status === "failed" ? (
              <CircleAlert aria-hidden className="size-4" />
            ) : dirty ? (
              <span aria-hidden className="size-1.5 rounded-full bg-amber-400" />
            ) : status === "saved" ? (
              <Check aria-hidden className="size-4" />
            ) : null}
            {status === "failed" ? labels.failed : dirty ? labels.unsaved : status === "saved" ? labels.saved : ""}
          </span>
          <label className="ml-auto flex items-center gap-2 text-sm text-fg-muted">
            {labels.template}
            <select
              value={template}
              onChange={(event) => {
                setTemplate(event.target.value as TemplateId);
                setStatus("idle");
              }}
              className="field min-h-8 w-auto py-1 text-sm"
            >
              {TEMPLATES.map((id) => (
                <option key={id} value={id}>
                  {labels.templates[id]}
                </option>
              ))}
            </select>
          </label>
          <div className="flex gap-2" title={dirty ? labels.saveFirst : undefined}>
            {(["pdf", "docx"] as const).map((format) =>
              dirty ? (
                <span key={format} aria-disabled="true" className="btn btn-secondary btn-sm cursor-not-allowed opacity-50">
                  <Download aria-hidden />
                  {format === "pdf" ? labels.downloadPdf : labels.downloadDocx}
                </span>
              ) : (
                <a key={format} href={exportHref(format)} className="btn btn-secondary btn-sm">
                  <Download aria-hidden />
                  {format === "pdf" ? labels.downloadPdf : labels.downloadDocx}
                </a>
              ),
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="section-title flex items-center gap-2">
            <Sparkles aria-hidden className="size-4 text-violet-300" />
            {labels.changes}
          </h2>
          {changes.length > 0 && (
            <span className="chip tone-ai font-mono tabular-nums">{fill(labels.acceptedCount, { accepted: included, total: changes.length })}</span>
          )}
        </div>
        {changes.length === 0 && (
          <p className="flex items-center gap-2 rounded-xl border border-dashed border-line-strong p-6 text-sm text-fg-muted">
            <CircleCheck aria-hidden className="size-4 shrink-0 text-emerald-400" />
            {labels.noChanges}
          </p>
        )}
        <ul className="space-y-3">
          {changes.map((change) => {
            const title =
              change.kind === "bullet" && experienceNames[change.experience]
                ? `${labels.kinds.bullet} · ${experienceNames[change.experience]}`
                : labels.kinds[change.kind];
            const showFlags = change.flags.length > 0 && !(change.kind === "add_skill" && !change.evidence);
            return (
              <li
                key={change.id}
                className={`space-y-3 rounded-xl border bg-surface p-4 transition-colors ${accepted[change.id] ? "border-violet-400/40" : "border-line opacity-70"}`}
              >
                <div className="flex items-start justify-between gap-3">
                  <h3 className="eyebrow text-violet-300">{title}</h3>
                  <label className="flex shrink-0 cursor-pointer items-center gap-2 text-sm font-medium text-fg">
                    <input
                      type="checkbox"
                      checked={accepted[change.id]}
                      onChange={(event) => {
                        const included = event.target.checked;
                        setAccepted((current) => ({ ...current, [change.id]: included }));
                        setStatus("idle");
                      }}
                      className="size-4 shrink-0 cursor-pointer accent-violet-500"
                    />
                    {labels.accept}
                  </label>
                </div>
                <ChangeBody change={change} labels={labels} />
                {showFlags && (
                  <p className="flex gap-2 rounded-lg border border-amber-400/25 bg-amber-500/[0.07] px-3 py-2 text-xs text-amber-200">
                    <TriangleAlert aria-hidden className="size-3.5 shrink-0 text-amber-400" />
                    {fill(labels.flagged, { items: change.flags.join(", ") })}
                  </p>
                )}
              </li>
            );
          })}
        </ul>
      </div>

      <div className="space-y-2">
        <h2 className="eyebrow">{labels.preview}</h2>
        <div className="overflow-hidden rounded-xl bg-raised/60 p-4 ring-1 ring-inset ring-line lg:sticky lg:top-[4.5rem]">
          <FitWidth>
            <div className="bg-white">
              <ResumePreview data={data} template={template} labels={documentLabels} />
            </div>
          </FitWidth>
        </div>
      </div>
    </div>
  );
}
