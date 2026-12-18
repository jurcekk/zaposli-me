"use client";

import Link from "next/link";
import { useOptimistic, useState, useTransition, type DragEvent } from "react";
import type { Locale } from "@/i18n/config";
import { daysUntil, STATUSES, type ApplicationStatus } from "@/lib/tracker/board";
import { addApplication, deleteApplication, moveApplication, updateApplication } from "./actions";

export type BoardItem = {
  id: string;
  title: string;
  company: string;
  url: string | null;
  status: ApplicationStatus;
  notes: string | null;
  appliedAt: string | null;
  remindAt: string | null;
  jobSlug: string | null;
  tailoredHref: string | null;
  letterHref: string | null;
};

export type BoardLabels = {
  statuses: Record<ApplicationStatus, string>;
  empty: string;
  add: string;
  addTitle: string;
  position: string;
  company: string;
  url: string;
  save: string;
  cancel: string;
  details: string;
  notes: string;
  appliedAt: string;
  remindAt: string;
  delete: string;
  deleteConfirm: string;
  moveTo: string;
  job: string;
  original: string;
  tailoredCv: string;
  letter: string;
  remindToday: string;
  remindIn: string;
  remindOverdue: string;
  failed: string;
};

const day = (iso: string | null) => (iso ? iso.slice(0, 10) : "");

function Reminder({ remindAt, labels }: { remindAt: string; labels: BoardLabels }) {
  const days = daysUntil(remindAt, new Date());
  const text = days === 0 ? labels.remindToday : days > 0 ? labels.remindIn.replace("{days}", String(days)) : labels.remindOverdue;
  const tone = days <= 0 ? "bg-amber-100 text-amber-800" : "bg-slate-100 text-slate-600";
  return <span className={`rounded px-1.5 py-0.5 text-xs ${tone}`}>{text}</span>;
}

function Card({ item, locale, labels, onMove }: { item: BoardItem; locale: Locale; labels: BoardLabels; onMove: (status: ApplicationStatus) => void }) {
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState(false);
  const links = [
    item.jobSlug && { href: `/${locale}/jobs/${item.jobSlug}`, label: labels.job, external: false },
    item.tailoredHref && { href: item.tailoredHref, label: labels.tailoredCv, external: false },
    item.letterHref && { href: item.letterHref, label: labels.letter, external: false },
    item.url && { href: item.url, label: labels.original, external: true },
  ].filter(Boolean) as { href: string; label: string; external: boolean }[];

  return (
    <li
      draggable
      onDragStart={(event) => event.dataTransfer.setData("text/plain", item.id)}
      className="cursor-grab space-y-2 rounded-lg border border-slate-200 bg-white p-3 text-sm shadow-sm active:cursor-grabbing"
    >
      <div>
        <p className="font-medium text-slate-900">{item.title}</p>
        <p className="text-slate-600">{item.company}</p>
      </div>
      {item.remindAt && <Reminder remindAt={item.remindAt} labels={labels} />}
      {links.length > 0 && (
        <p className="flex flex-wrap gap-x-3 gap-y-1 text-xs">
          {links.map((link) =>
            link.external ? (
              <a key={link.label} href={link.href} target="_blank" rel="noopener noreferrer nofollow" className="text-indigo-700 hover:underline">
                {link.label} ↗
              </a>
            ) : (
              <Link key={link.label} href={link.href} className="text-indigo-700 hover:underline">
                {link.label}
              </Link>
            ),
          )}
        </p>
      )}
      <div className="flex items-center gap-2">
        <select
          aria-label={labels.moveTo}
          value={item.status}
          onChange={(event) => onMove(event.target.value as ApplicationStatus)}
          className="min-w-0 flex-1 rounded border border-slate-200 px-1.5 py-1 text-xs"
        >
          {STATUSES.map((status) => (
            <option key={status} value={status}>
              {labels.statuses[status]}
            </option>
          ))}
        </select>
        <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} className="text-xs text-slate-500 hover:text-slate-900">
          {labels.details}
        </button>
      </div>
      {open && (
        <form
          className="space-y-2 border-t border-slate-100 pt-2"
          onSubmit={(event) => {
            event.preventDefault();
            const form = new FormData(event.currentTarget);
            startTransition(async () => {
              const result = await updateApplication({
                id: item.id,
                notes: String(form.get("notes") ?? ""),
                remindAt: String(form.get("remindAt") ?? ""),
                appliedAt: String(form.get("appliedAt") ?? ""),
              });
              setError("error" in result);
              if (!("error" in result)) setOpen(false);
            });
          }}
        >
          <label className="block space-y-1 text-xs text-slate-600">
            <span>{labels.notes}</span>
            <textarea name="notes" defaultValue={item.notes ?? ""} rows={3} maxLength={5000} className="w-full rounded border border-slate-200 px-2 py-1 text-sm" />
          </label>
          <div className="grid grid-cols-2 gap-2">
            <label className="space-y-1 text-xs text-slate-600">
              <span>{labels.appliedAt}</span>
              <input type="date" name="appliedAt" defaultValue={day(item.appliedAt)} className="w-full rounded border border-slate-200 px-1 py-1 text-xs" />
            </label>
            <label className="space-y-1 text-xs text-slate-600">
              <span>{labels.remindAt}</span>
              <input type="date" name="remindAt" defaultValue={day(item.remindAt)} className="w-full rounded border border-slate-200 px-1 py-1 text-xs" />
            </label>
          </div>
          <div className="flex items-center gap-2">
            <button type="submit" disabled={pending} className="rounded bg-indigo-600 px-2 py-1 text-xs font-medium text-white hover:bg-indigo-500 disabled:opacity-60">
              {labels.save}
            </button>
            <button
              type="button"
              disabled={pending}
              onClick={() => {
                if (!confirm(labels.deleteConfirm)) return;
                startTransition(async () => {
                  const result = await deleteApplication({ id: item.id });
                  setError("error" in result);
                });
              }}
              className="ml-auto text-xs text-red-700 hover:underline"
            >
              {labels.delete}
            </button>
          </div>
          {error && <p role="alert" className="text-xs text-red-700">{labels.failed}</p>}
        </form>
      )}
    </li>
  );
}

function AddForm({ labels }: { labels: BoardLabels }) {
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState(false);
  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="rounded-md bg-white px-3 py-1.5 text-sm text-slate-700 ring-1 ring-slate-300 hover:bg-slate-50">
        + {labels.add}
      </button>
    );
  }
  const field = "rounded-md border border-slate-300 px-2 py-1.5 text-sm";
  return (
    <form
      className="flex flex-wrap items-end gap-2 rounded-lg border border-slate-200 bg-white p-3"
      onSubmit={(event) => {
        event.preventDefault();
        const formElement = event.currentTarget;
        const form = new FormData(formElement);
        startTransition(async () => {
          const result = await addApplication({ title: String(form.get("title")), company: String(form.get("company")), url: String(form.get("url") ?? "") });
          setError("error" in result);
          if (!("error" in result)) {
            formElement.reset();
            setOpen(false);
          }
        });
      }}
    >
      <p className="w-full text-sm font-medium">{labels.addTitle}</p>
      <input name="title" required maxLength={200} placeholder={labels.position} aria-label={labels.position} className={field} />
      <input name="company" required maxLength={200} placeholder={labels.company} aria-label={labels.company} className={field} />
      <input name="url" type="url" maxLength={2000} placeholder={labels.url} aria-label={labels.url} className={`${field} min-w-60 flex-1`} />
      <button type="submit" disabled={pending} className="rounded-md bg-indigo-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-indigo-500 disabled:opacity-60">
        {labels.save}
      </button>
      <button type="button" onClick={() => setOpen(false)} className="text-sm text-slate-500 hover:text-slate-900">
        {labels.cancel}
      </button>
      {error && <p role="alert" className="w-full text-sm text-red-700">{labels.failed}</p>}
    </form>
  );
}

export function TrackerBoard({ items, locale, labels }: { items: BoardItem[]; locale: Locale; labels: BoardLabels }) {
  const [, startTransition] = useTransition();
  const [failed, setFailed] = useState(false);
  const [optimistic, setOptimistic] = useOptimistic(items, (current, move: { id: string; status: ApplicationStatus }) =>
    current.map((item) => (item.id === move.id ? { ...item, status: move.status } : item)),
  );
  const [over, setOver] = useState<ApplicationStatus | null>(null);

  const move = (id: string, status: ApplicationStatus) => {
    if (optimistic.find((item) => item.id === id)?.status === status) return;
    startTransition(async () => {
      setOptimistic({ id, status });
      const result = await moveApplication({ id, status });
      setFailed("error" in result);
    });
  };
  const drop = (status: ApplicationStatus) => (event: DragEvent) => {
    event.preventDefault();
    setOver(null);
    const id = event.dataTransfer.getData("text/plain");
    if (id) move(id, status);
  };

  return (
    <div className="space-y-4">
      <AddForm labels={labels} />
      {failed && <p role="alert" className="text-sm text-red-700">{labels.failed}</p>}
      {optimistic.length === 0 && <p className="rounded-lg border border-dashed border-slate-300 p-6 text-sm text-slate-600">{labels.empty}</p>}
      <div className="grid gap-3 md:grid-cols-5">
        {STATUSES.map((status) => {
          const column = optimistic.filter((item) => item.status === status);
          return (
            <section
              key={status}
              aria-label={labels.statuses[status]}
              onDragOver={(event) => {
                event.preventDefault();
                setOver(status);
              }}
              onDragLeave={() => setOver(null)}
              onDrop={drop(status)}
              className={`min-h-32 space-y-2 rounded-lg p-2 ${over === status ? "bg-indigo-50 ring-2 ring-indigo-200" : "bg-slate-100"}`}
            >
              <h2 className="flex items-center justify-between px-1 text-xs font-semibold uppercase tracking-wide text-slate-600">
                {labels.statuses[status]}
                <span className="font-normal text-slate-400">{column.length}</span>
              </h2>
              <ul className="space-y-2">
                {column.map((item) => (
                  <Card key={item.id} item={item} locale={locale} labels={labels} onMove={(next) => move(item.id, next)} />
                ))}
              </ul>
            </section>
          );
        })}
      </div>
    </div>
  );
}
