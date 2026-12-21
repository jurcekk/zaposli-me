"use client";

import { useCallback, useEffect, useState, useTransition, type ReactNode } from "react";
import { ArrowDown, ArrowUp, Check, CircleAlert, Download, LoaderCircle, Plus, Save, Trash2 } from "lucide-react";
import { ResumePreview } from "@/components/resume-preview";
import type { Locale } from "@/i18n/config";
import { TEMPLATES, type DocumentLabels, type TemplateId } from "@/lib/resume/document";
import type { ResumeData } from "@/lib/resume/schema";
import { attempt } from "@/lib/attempt";
import { saveResume } from "../../actions";
import { FitWidth } from "@/components/fit-width";

type CvLanguage = "sr" | "en";
type Fields = Record<
  | "name" | "headline" | "email" | "phone" | "location" | "summary" | "links" | "linkLabel" | "linkUrl"
  | "title" | "company" | "jobLocation" | "start" | "end" | "current" | "bullets" | "institution" | "degree" | "field"
  | "group" | "items" | "projectName" | "description" | "technologies" | "url" | "languageName" | "level"
  | "certName" | "issuer" | "date",
  string
>;

export type EditorLabels = {
  save: string;
  saving: string;
  saved: string;
  unsaved: string;
  saveFirst: string;
  settings: string;
  cvTitle: string;
  template: string;
  templates: Record<TemplateId, string>;
  cvLanguage: string;
  languages: Record<CvLanguage, string>;
  preview: string;
  downloadPdf: string;
  downloadDocx: string;
  add: string;
  remove: string;
  moveUp: string;
  moveDown: string;
  failed: string;
  fields: Fields;
};

const input = "field text-sm";
const card = "card space-y-4 p-4 sm:p-5";

export function ResumeEditor({
  resumeId,
  locale,
  initial,
  labels,
  documentLabels,
}: {
  resumeId: string;
  locale: Locale;
  initial: { title: string | null; template: TemplateId; language: CvLanguage; data: ResumeData };
  labels: EditorLabels;
  documentLabels: Record<CvLanguage, DocumentLabels>;
}) {
  const [data, setData] = useState(initial.data);
  const [title, setTitle] = useState(initial.title ?? "");
  const [template, setTemplate] = useState(initial.template);
  const [language, setLanguage] = useState(initial.language);
  const [dirty, setDirty] = useState(false);
  const [status, setStatus] = useState<"idle" | "saved" | "error">("idle");
  const [saving, startSaving] = useTransition();
  const f = labels.fields;
  const sections = documentLabels[locale];

  /** Immutable update: the recipe edits a copy. */
  const update = (recipe: (draft: ResumeData) => void) => {
    setData((previous) => {
      const next = structuredClone(previous);
      recipe(next);
      return next;
    });
    setDirty(true);
    setStatus("idle");
  };
  const touch = <T,>(setter: (value: T) => void) => (value: T) => {
    setter(value);
    setDirty(true);
    setStatus("idle");
  };

  const save = useCallback(() => {
    startSaving(async () => {
      const result = await attempt(() => saveResume({ resumeId, title: title.trim() || null, template, language, data }));
      if (result && "savedAt" in result) {
        setDirty(false);
        setStatus("saved");
      } else setStatus("error");
    });
  }, [resumeId, title, template, language, data]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key === "s") {
        event.preventDefault();
        save();
      }
    };
    const onLeave = (event: BeforeUnloadEvent) => {
      if (dirty) event.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("beforeunload", onLeave);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("beforeunload", onLeave);
    };
  }, [save, dirty]);

  const exportHref = (format: "pdf" | "docx") => `/${locale}/cv/${resumeId}/export?format=${format}&template=${template}`;

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <div className="space-y-4">
        <div className="sticky top-14 z-20 -mx-4 flex flex-wrap items-center gap-3 border-b border-line bg-canvas/85 px-4 py-3 backdrop-blur-md sm:-mx-6 sm:px-6 lg:mx-0 lg:rounded-b-lg lg:px-0">
          <button type="button" onClick={save} disabled={saving || !dirty} className="btn btn-primary btn-sm">
            {saving ? <LoaderCircle aria-hidden className="animate-spin" /> : <Save aria-hidden />}
            {saving ? labels.saving : labels.save}
          </button>
          <span
            role="status"
            className={`flex items-center gap-1.5 text-sm ${status === "error" ? "text-rose-300" : dirty ? "text-amber-300" : "text-emerald-300"}`}
          >
            {status === "error" ? (
              <CircleAlert aria-hidden className="size-4" />
            ) : !dirty && status === "saved" ? (
              <Check aria-hidden className="size-4" />
            ) : dirty ? (
              <span aria-hidden className="size-1.5 rounded-full bg-amber-400" />
            ) : null}
            {status === "error" ? labels.failed : dirty ? labels.unsaved : status === "saved" ? labels.saved : ""}
          </span>
          <div className="ml-auto flex gap-2">
            {(["pdf", "docx"] as const).map((format) =>
              dirty ? (
                <span key={format} title={labels.saveFirst} aria-disabled="true" className="btn btn-secondary btn-sm cursor-not-allowed opacity-50">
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

        <section className={card}>
          <h2 className="section-title">{labels.settings}</h2>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Labeled label={labels.cvTitle}>
              <input className={input} value={title} onChange={(e) => touch(setTitle)(e.target.value)} />
            </Labeled>
            <Labeled label={labels.template}>
              <select className={input} value={template} onChange={(e) => touch(setTemplate)(e.target.value as TemplateId)}>
                {TEMPLATES.map((id) => (
                  <option key={id} value={id}>
                    {labels.templates[id]}
                  </option>
                ))}
              </select>
            </Labeled>
            <Labeled label={labels.cvLanguage}>
              <select className={input} value={language} onChange={(e) => touch(setLanguage)(e.target.value as CvLanguage)}>
                {(["sr", "en"] as const).map((id) => (
                  <option key={id} value={id}>
                    {labels.languages[id]}
                  </option>
                ))}
              </select>
            </Labeled>
          </div>
        </section>

        <section className={card}>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Text label={f.name} value={data.basics.name} onChange={(v) => update((d) => void (d.basics.name = v))} />
            <Text label={f.headline} value={data.basics.headline} onChange={(v) => update((d) => void (d.basics.headline = v))} />
            <Text label={f.email} value={data.basics.email} onChange={(v) => update((d) => void (d.basics.email = v))} />
            <Text label={f.phone} value={data.basics.phone} onChange={(v) => update((d) => void (d.basics.phone = v))} />
            <Text label={f.location} value={data.basics.location} onChange={(v) => update((d) => void (d.basics.location = v))} />
          </div>
          <Text label={f.summary} multiline value={data.basics.summary} onChange={(v) => update((d) => void (d.basics.summary = v))} />
          <ListEditor
            title={f.links}
            labels={labels}
            items={data.basics.links}
            onChange={(recipe) => update((d) => recipe(d.basics.links))}
            create={() => ({ label: "", url: "" })}
            render={(link, edit) => (
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_2fr]">
                <Text label={f.linkLabel} value={link.label} onChange={(v) => edit((l) => void (l.label = v ?? ""))} />
                <Text label={f.linkUrl} value={link.url} onChange={(v) => edit((l) => void (l.url = v ?? ""))} />
              </div>
            )}
          />
        </section>

        <Section title={sections.experience}>
          <ListEditor
            labels={labels}
            items={data.experience}
            onChange={(recipe) => update((d) => recipe(d.experience))}
            create={() => ({ company: "", title: "", location: null, start: null, end: null, current: false, bullets: [] })}
            render={(job, edit) => (
              <div className="space-y-2">
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <Text label={f.title} value={job.title} onChange={(v) => edit((j) => void (j.title = v ?? ""))} />
                  <Text label={f.company} value={job.company} onChange={(v) => edit((j) => void (j.company = v ?? ""))} />
                  <Text label={f.jobLocation} value={job.location} onChange={(v) => edit((j) => void (j.location = v))} />
                  <div className="grid grid-cols-2 gap-2">
                    <Text label={f.start} value={job.start} onChange={(v) => edit((j) => void (j.start = v))} />
                    <Text label={f.end} value={job.current ? null : job.end} disabled={job.current} onChange={(v) => edit((j) => void (j.end = v))} />
                  </div>
                </div>
                <label className="flex cursor-pointer items-center gap-2 text-sm text-fg-muted">
                  <input type="checkbox" className="check" checked={job.current} onChange={(e) => edit((j) => void (j.current = e.target.checked))} />
                  {f.current}
                </label>
                <LinesField label={f.bullets} values={job.bullets} onChange={(v) => edit((j) => void (j.bullets = v))} />
              </div>
            )}
          />
        </Section>

        <Section title={sections.projects}>
          <ListEditor
            labels={labels}
            items={data.projects}
            onChange={(recipe) => update((d) => recipe(d.projects))}
            create={() => ({ name: "", description: null, technologies: [], url: null })}
            render={(project, edit) => (
              <div className="space-y-2">
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <Text label={f.projectName} value={project.name} onChange={(v) => edit((p) => void (p.name = v ?? ""))} />
                  <Text label={f.url} value={project.url} onChange={(v) => edit((p) => void (p.url = v))} />
                </div>
                <Text label={f.description} multiline value={project.description} onChange={(v) => edit((p) => void (p.description = v))} />
                <CommaField label={f.technologies} values={project.technologies} onChange={(v) => edit((p) => void (p.technologies = v))} />
              </div>
            )}
          />
        </Section>

        <Section title={sections.education}>
          <ListEditor
            labels={labels}
            items={data.education}
            onChange={(recipe) => update((d) => recipe(d.education))}
            create={() => ({ institution: "", degree: null, field: null, start: null, end: null })}
            render={(school, edit) => (
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <Text label={f.institution} value={school.institution} onChange={(v) => edit((s) => void (s.institution = v ?? ""))} />
                <Text label={f.degree} value={school.degree} onChange={(v) => edit((s) => void (s.degree = v))} />
                <Text label={f.field} value={school.field} onChange={(v) => edit((s) => void (s.field = v))} />
                <div className="grid grid-cols-2 gap-2">
                  <Text label={f.start} value={school.start} onChange={(v) => edit((s) => void (s.start = v))} />
                  <Text label={f.end} value={school.end} onChange={(v) => edit((s) => void (s.end = v))} />
                </div>
              </div>
            )}
          />
        </Section>

        <Section title={sections.skills}>
          <ListEditor
            labels={labels}
            items={data.skills}
            onChange={(recipe) => update((d) => recipe(d.skills))}
            create={() => ({ group: null, items: [] })}
            render={(group, edit) => (
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_2fr]">
                <Text label={f.group} value={group.group} onChange={(v) => edit((g) => void (g.group = v))} />
                <CommaField label={f.items} values={group.items} onChange={(v) => edit((g) => void (g.items = v))} />
              </div>
            )}
          />
        </Section>

        <Section title={sections.languages}>
          <ListEditor
            labels={labels}
            items={data.languages}
            onChange={(recipe) => update((d) => recipe(d.languages))}
            create={() => ({ name: "", level: null })}
            render={(language, edit) => (
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <Text label={f.languageName} value={language.name} onChange={(v) => edit((l) => void (l.name = v ?? ""))} />
                <Text label={f.level} value={language.level} onChange={(v) => edit((l) => void (l.level = v))} />
              </div>
            )}
          />
        </Section>

        <Section title={sections.certifications}>
          <ListEditor
            labels={labels}
            items={data.certifications}
            onChange={(recipe) => update((d) => recipe(d.certifications))}
            create={() => ({ name: "", issuer: null, date: null })}
            render={(cert, edit) => (
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                <Text label={f.certName} value={cert.name} onChange={(v) => edit((c) => void (c.name = v ?? ""))} />
                <Text label={f.issuer} value={cert.issuer} onChange={(v) => edit((c) => void (c.issuer = v))} />
                <Text label={f.date} value={cert.date} onChange={(v) => edit((c) => void (c.date = v))} />
              </div>
            )}
          />
        </Section>
      </div>

      <aside className="hidden lg:block">
        <div className="sticky top-[4.5rem] space-y-2">
          <p className="eyebrow">{labels.preview}</p>
          <div className="max-h-[calc(100dvh-7.5rem)] overflow-auto rounded-xl bg-raised/60 p-4 ring-1 ring-inset ring-line">
            {/* An A4 page at about two thirds of its size */}
            <FitWidth>
              <div className="min-h-[842pt] bg-white">
                <ResumePreview data={data} template={template} labels={documentLabels[language]} />
              </div>
            </FitWidth>
          </div>
        </div>
      </aside>
    </div>
  );
}

function Labeled({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block space-y-1.5 text-xs font-medium text-fg-subtle">
      <span>{label}</span>
      {children}
    </label>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className={card}>
      <h2 className="section-title">{title}</h2>
      {children}
    </section>
  );
}

/** Text input; empty text is stored as null. */
function Text({
  label,
  value,
  onChange,
  multiline = false,
  disabled = false,
}: {
  label: string;
  value: string | null;
  onChange: (value: string | null) => void;
  multiline?: boolean;
  disabled?: boolean;
}) {
  const props = {
    className: input,
    value: value ?? "",
    disabled,
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => onChange(e.target.value === "" ? null : e.target.value),
  };
  return <Labeled label={label}>{multiline ? <textarea rows={4} {...props} /> : <input {...props} />}</Labeled>;
}

/** Keeps the typed text as is (trailing commas, blank lines) while the parsed list updates live. */
function useListText(values: string[], join: string, split: (text: string) => string[]) {
  const [text, setText] = useState(() => values.join(join));
  const [last, setLast] = useState(values);
  if (values !== last && split(text).join("\u0000") !== values.join("\u0000")) {
    // Changed from outside (e.g. the item moved): show the new values
    setLast(values);
    setText(values.join(join));
  }
  return [text, setText] as const;
}

const splitLines = (text: string) =>
  text
    .split("\n")
    .map((line) => line.replace(/^\s*[•\-*–]\s*/, "").trim())
    .filter(Boolean);
const splitCommas = (text: string) =>
  text
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);

function LinesField({ label, values, onChange }: { label: string; values: string[]; onChange: (values: string[]) => void }) {
  const [text, setText] = useListText(values, "\n", splitLines);
  return (
    <Labeled label={label}>
      <textarea
        rows={Math.min(10, Math.max(3, values.length + 1))}
        className={input}
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          onChange(splitLines(e.target.value));
        }}
      />
    </Labeled>
  );
}

function CommaField({ label, values, onChange }: { label: string; values: string[]; onChange: (values: string[]) => void }) {
  const [text, setText] = useListText(values, ", ", splitCommas);
  return (
    <Labeled label={label}>
      <input
        className={input}
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          onChange(splitCommas(e.target.value));
        }}
      />
    </Labeled>
  );
}

function ListEditor<T>({
  title,
  items,
  labels,
  onChange,
  create,
  render,
}: {
  title?: string;
  items: T[];
  labels: EditorLabels;
  onChange: (recipe: (list: T[]) => void) => void;
  create: () => T;
  render: (item: T, edit: (recipe: (item: T) => void) => void) => ReactNode;
}) {
  const move = (from: number, to: number) =>
    onChange((list) => {
      const [item] = list.splice(from, 1);
      list.splice(to, 0, item);
    });
  return (
    <div className="space-y-2">
      {title && <p className="text-xs font-medium text-fg-subtle">{title}</p>}
      {items.map((item, index) => (
        <div key={index} className="space-y-3 rounded-lg border border-line bg-raised/50 p-3">
          {render(item, (recipe) => onChange((list) => recipe(list[index])))}
          <div className="flex justify-end gap-1 text-xs">
            <IconButton label={labels.moveUp} disabled={index === 0} onClick={() => move(index, index - 1)}>
              <ArrowUp className="size-3.5" />
            </IconButton>
            <IconButton label={labels.moveDown} disabled={index === items.length - 1} onClick={() => move(index, index + 1)}>
              <ArrowDown className="size-3.5" />
            </IconButton>
            <button type="button" onClick={() => onChange((list) => void list.splice(index, 1))} className="btn btn-ghost-danger btn-sm">
              <Trash2 aria-hidden />
              {labels.remove}
            </button>
          </div>
        </div>
      ))}
      <button
        type="button"
        onClick={() => onChange((list) => void list.push(create()))}
        className="inline-flex cursor-pointer items-center gap-1.5 rounded-md px-2.5 py-1.5 text-sm font-medium text-brand-400 transition-colors hover:bg-brand-500/10 hover:text-brand-300 [&>svg]:size-4"
      >
        <Plus aria-hidden />
        {labels.add}
      </button>
    </div>
  );
}

function IconButton({ label, disabled, onClick, children }: { label: string; disabled: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className="inline-flex size-8 cursor-pointer items-center justify-center rounded-md text-fg-muted transition-colors hover:bg-white/[0.06] hover:text-fg disabled:cursor-not-allowed disabled:opacity-30"
    >
      {children}
    </button>
  );
}
