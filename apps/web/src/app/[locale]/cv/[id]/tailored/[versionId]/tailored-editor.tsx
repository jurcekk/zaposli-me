"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import { ResumePreview } from "@/components/resume-preview";
import type { Locale } from "@/i18n/config";
import { TEMPLATES, type DocumentLabels, type TemplateId } from "@/lib/resume/document";
import type { ResumeData } from "@/lib/resume/schema";
import { applyChanges, type TailorChange } from "@/lib/tailor/changes";
import { saveTailoredChoices } from "../actions";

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

function ChangeBody({ change, labels }: { change: TailorChange; labels: TailorLabels }) {
  switch (change.kind) {
    case "headline":
    case "summary":
    case "bullet":
      return (
        <div className="space-y-2 text-sm">
          {change.before && (
            <p className="text-slate-500">
              <span className="mr-1 text-xs font-medium uppercase tracking-wide">{labels.before}:</span>
              {change.before}
            </p>
          )}
          <p className="text-slate-900">
            <span className="mr-1 text-xs font-medium uppercase tracking-wide text-emerald-700">{labels.after}:</span>
            {change.after}
          </p>
          {change.reason && <p className="text-xs text-slate-500">{change.reason}</p>}
        </div>
      );
    case "skills_order":
      return (
        <div className="space-y-2 text-sm">
          <p className="text-slate-500">
            <span className="mr-1 text-xs font-medium uppercase tracking-wide">{labels.before}:</span>
            {change.before.flatMap((group) => group.items).join(", ")}
          </p>
          <p className="text-slate-900">
            <span className="mr-1 text-xs font-medium uppercase tracking-wide text-emerald-700">{labels.after}:</span>
            {change.after.flatMap((group) => group.items).join(", ")}
          </p>
          <p className="text-xs text-slate-500">{labels.skillsOrderReason}</p>
        </div>
      );
    case "add_skill":
      return (
        <div className="space-y-1 text-sm">
          <p className="font-medium text-slate-900">{change.skill}</p>
          <p className={change.evidence ? "text-xs text-slate-500" : "text-xs text-amber-800"}>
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
      const result = await saveTailoredChoices({ versionId, accepted, template });
      if ("error" in result) setStatus("failed");
      else {
        setSaved({ accepted, template });
        setStatus("saved");
      }
    });
  const exportHref = (format: "pdf" | "docx") => `/${locale}/cv/${resumeId}/export?format=${format}&version=${versionId}`;

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <div className="space-y-4">
        <div className="sticky top-0 z-10 flex flex-wrap items-center gap-3 rounded-lg border border-slate-200 bg-white/95 p-3 backdrop-blur">
          <button
            type="button"
            onClick={save}
            disabled={pending || !dirty}
            className="rounded-md bg-indigo-600 px-4 py-1.5 text-sm font-medium text-white hover:bg-indigo-500 disabled:opacity-50"
          >
            {pending ? labels.saving : labels.save}
          </button>
          <span role="status" className={`text-sm ${dirty ? "text-amber-700" : status === "failed" ? "text-red-700" : "text-slate-500"}`}>
            {dirty ? labels.unsaved : status === "failed" ? labels.failed : status === "saved" ? labels.saved : ""}
          </span>
          <label className="ml-auto flex items-center gap-2 text-sm">
            {labels.template}
            <select
              value={template}
              onChange={(event) => setTemplate(event.target.value as TemplateId)}
              className="rounded-md border border-slate-300 px-2 py-1"
            >
              {TEMPLATES.map((id) => (
                <option key={id} value={id}>
                  {labels.templates[id]}
                </option>
              ))}
            </select>
          </label>
          <div className="flex gap-2 text-sm" title={dirty ? labels.saveFirst : undefined}>
            {(["pdf", "docx"] as const).map((format) =>
              dirty ? (
                <span key={format} aria-disabled className="cursor-not-allowed rounded-md px-3 py-1.5 text-slate-400 ring-1 ring-slate-200">
                  {format === "pdf" ? labels.downloadPdf : labels.downloadDocx}
                </span>
              ) : (
                <a key={format} href={exportHref(format)} className="rounded-md bg-white px-3 py-1.5 text-slate-700 ring-1 ring-slate-300 hover:bg-slate-50">
                  {format === "pdf" ? labels.downloadPdf : labels.downloadDocx}
                </a>
              ),
            )}
          </div>
        </div>

        <div className="flex items-baseline justify-between">
          <h2 className="font-semibold">{labels.changes}</h2>
          {changes.length > 0 && (
            <span className="text-sm text-slate-500">{fill(labels.acceptedCount, { accepted: included, total: changes.length })}</span>
          )}
        </div>
        {changes.length === 0 && <p className="rounded-lg border border-dashed border-slate-300 p-6 text-sm text-slate-600">{labels.noChanges}</p>}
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
                className={`space-y-2 rounded-lg border bg-white p-4 ${accepted[change.id] ? "border-emerald-300" : "border-slate-200"}`}
              >
                <div className="flex items-start justify-between gap-3">
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">{title}</h3>
                  <label className="flex shrink-0 items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      checked={accepted[change.id]}
                      onChange={(event) => setAccepted((current) => ({ ...current, [change.id]: event.target.checked }))}
                      className="h-4 w-4 rounded border-slate-300"
                    />
                    {labels.accept}
                  </label>
                </div>
                <ChangeBody change={change} labels={labels} />
                {showFlags && (
                  <p className="rounded bg-amber-50 px-2 py-1 text-xs text-amber-800">{fill(labels.flagged, { items: change.flags.join(", ") })}</p>
                )}
              </li>
            );
          })}
        </ul>
      </div>

      <div className="space-y-2">
        <h2 className="text-sm font-medium text-slate-500">{labels.preview}</h2>
        <div className="overflow-hidden rounded-lg bg-slate-200 p-4 lg:sticky lg:top-4">
          <div className="mx-auto w-[595pt] shadow-md" style={{ zoom: 0.68 }}>
            <div className="bg-white">
              <ResumePreview data={data} template={template} labels={documentLabels} />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
