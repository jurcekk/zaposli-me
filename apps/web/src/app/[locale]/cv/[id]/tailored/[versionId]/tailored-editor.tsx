"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import { ResumePreview } from "@/components/resume-preview";
import type { Locale } from "@/i18n/config";
import { TEMPLATES, type DocumentLabels, type TemplateId } from "@/lib/resume/document";
import type { ResumeData } from "@/lib/resume/schema";
import { applyChanges, type TailorChange } from "@/lib/tailor/changes";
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
      ? { box: "border-rose-100 bg-rose-50/60 text-slate-600", label: "text-rose-600" }
      : { box: "border-emerald-100 bg-emerald-50/60 font-semibold text-slate-800", label: "text-emerald-600" };
  return (
    <div className={`rounded-2xl border-2 p-3 ${style.box}`}>
      <p className={`mb-0.5 text-xs font-extrabold uppercase tracking-wide ${style.label}`}>{label}</p>
      <p>{children}</p>
    </div>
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
          {change.reason && <p className="text-xs font-semibold text-violet-600">💡 {change.reason}</p>}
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
          <p className="text-xs font-semibold text-violet-600">💡 {labels.skillsOrderReason}</p>
        </div>
      );
    case "add_skill":
      return (
        <div className="space-y-1 text-sm">
          <p className="chip bg-violet-100 text-violet-800">+ {change.skill}</p>
          <p className={change.evidence ? "text-xs font-semibold text-slate-500" : "text-xs font-bold text-amber-700"}>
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
        <div className="card sticky top-0 z-10 flex flex-wrap items-center gap-3 bg-white/95 p-3 backdrop-blur">
          <button
            type="button"
            onClick={save}
            disabled={pending || !dirty}
            className="btn btn-primary btn-sm"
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
              className="field px-2.5 py-1 rounded-xl"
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
                <span key={format} aria-disabled className="cursor-not-allowed rounded-xl px-3 py-1.5 text-slate-400 ring-1 ring-slate-200">
                  {format === "pdf" ? labels.downloadPdf : labels.downloadDocx}
                </span>
              ) : (
                <a key={format} href={exportHref(format)} className="btn btn-secondary btn-sm">
                  {format === "pdf" ? labels.downloadPdf : labels.downloadDocx}
                </a>
              ),
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-xl font-black text-slate-800">
            <span aria-hidden>✨</span>
            {labels.changes}
          </h2>
          {changes.length > 0 && (
            <span className="chip bg-violet-100 text-violet-800">{fill(labels.acceptedCount, { accepted: included, total: changes.length })}</span>
          )}
        </div>
        {changes.length === 0 && <p className="card border-dashed p-6 text-sm font-semibold text-slate-600">🎉 {labels.noChanges}</p>}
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
                className={`space-y-3 rounded-3xl border-2 bg-white p-4 transition-colors ${accepted[change.id] ? "border-violet-300 shadow-[0_4px_0_var(--color-violet-200)]" : "border-slate-200 opacity-80"}`}
              >
                <div className="flex items-start justify-between gap-3">
                  <h3 className="text-xs font-extrabold uppercase tracking-wide text-violet-600">{title}</h3>
                  <label className="flex shrink-0 cursor-pointer items-center gap-2 text-sm font-bold text-slate-700">
                    <input
                      type="checkbox"
                      checked={accepted[change.id]}
                      onChange={(event) => setAccepted((current) => ({ ...current, [change.id]: event.target.checked }))}
                      className="size-5 shrink-0 accent-violet-600"
                    />
                    {labels.accept}
                  </label>
                </div>
                <ChangeBody change={change} labels={labels} />
                {showFlags && (
                  <p className="rounded-xl bg-amber-50 px-3 py-2 text-xs font-bold text-amber-800">⚠️ {fill(labels.flagged, { items: change.flags.join(", ") })}</p>
                )}
              </li>
            );
          })}
        </ul>
      </div>

      <div className="space-y-2">
        <h2 className="text-sm font-semibold text-slate-500">{labels.preview}</h2>
        <div className="overflow-hidden rounded-3xl bg-slate-200 p-4 lg:sticky lg:top-4">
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
