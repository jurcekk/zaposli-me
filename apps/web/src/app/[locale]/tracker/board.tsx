"use client";

import Link from "next/link";
import { useOptimistic, useState, useTransition, type DragEvent } from "react";
import { AlarmClock, BadgeCheck, Bookmark, ChevronDown, CircleX, ClipboardList, ExternalLink, MessagesSquare, Plus, Send, Trash2, type LucideIcon } from "lucide-react";
import { celebrate } from "@/components/fx";
import type { Locale } from "@/i18n/config";
import { daysUntil, STATUSES, type ApplicationStatus } from "@/lib/tracker/board";

/** Each column's color and icon; moving a job to an offer is worth a celebration. */
const COLUMNS: Record<ApplicationStatus, { icon: LucideIcon; iconClass: string; over: string }> = {
  saved: { icon: Bookmark, iconClass: "text-fg-muted", over: "ring-line-strong" },
  applied: { icon: Send, iconClass: "text-brand-400", over: "ring-brand-400/50" },
  interview: { icon: MessagesSquare, iconClass: "text-violet-300", over: "ring-violet-400/50" },
  offer: { icon: BadgeCheck, iconClass: "text-emerald-400", over: "ring-emerald-400/50" },
  rejected: { icon: CircleX, iconClass: "text-rose-400", over: "ring-rose-400/50" },
};
const CELEBRATE: readonly ApplicationStatus[] = ["offer"];
import { ErrorNotice } from "@/components/error-notice";
import { attempt } from "@/lib/attempt";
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
  return (
    <span className={`chip ${days <= 0 ? "tone-warning" : ""}`}>
      <AlarmClock aria-hidden />
      {text}
    </span>
  );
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
      className="animate-pop cursor-grab space-y-2.5 rounded-lg border border-line bg-surface p-3 text-sm shadow-sm shadow-black/20 transition-colors hover:border-line-strong active:cursor-grabbing"
    >
      <div>
        <p className="font-medium leading-snug text-fg">{item.title}</p>
        <p className="text-fg-muted">{item.company}</p>
      </div>
      {item.remindAt && <Reminder remindAt={item.remindAt} labels={labels} />}
      {links.length > 0 && (
        <p className="flex flex-wrap gap-x-3 gap-y-1 text-xs">
          {links.map((link) =>
            link.external ? (
              <a key={link.label} href={link.href} target="_blank" rel="noopener noreferrer nofollow" className="link inline-flex items-center gap-1">
                {link.label}
                <ExternalLink aria-hidden className="size-3" />
              </a>
            ) : (
              <Link key={link.label} href={link.href} className="link">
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
          className="field min-h-8 min-w-0 flex-1 px-2 py-1 text-xs"
        >
          {STATUSES.map((status) => (
            <option key={status} value={status}>
              {labels.statuses[status]}
            </option>
          ))}
        </select>
        <button
          type="button"
          onClick={() => setOpen(!open)}
          aria-expanded={open}
          className="inline-flex min-h-8 cursor-pointer items-center gap-1 rounded-md px-2 text-xs font-medium text-fg-muted transition-colors hover:bg-white/5 hover:text-fg"
        >
          {labels.details}
          <ChevronDown aria-hidden className={`size-3.5 transition-transform ${open ? "rotate-180" : ""}`} />
        </button>
      </div>
      {open && (
        <form
          className="space-y-2.5 border-t border-line pt-2.5"
          onSubmit={(event) => {
            event.preventDefault();
            const form = new FormData(event.currentTarget);
            startTransition(async () => {
              const result = await attempt(() =>
                updateApplication({
                  id: item.id,
                  notes: String(form.get("notes") ?? ""),
                  remindAt: String(form.get("remindAt") ?? ""),
                  appliedAt: String(form.get("appliedAt") ?? ""),
                }),
              );
              const saved = !!result && !("error" in result);
              setError(!saved);
              if (saved) setOpen(false);
            });
          }}
        >
          <label className="block space-y-1 text-xs font-medium text-fg-subtle">
            <span>{labels.notes}</span>
            <textarea name="notes" defaultValue={item.notes ?? ""} rows={3} maxLength={5000} className="field w-full px-2.5 py-1.5 text-sm" />
          </label>
          <div className="grid grid-cols-2 gap-2">
            <label className="space-y-1 text-xs font-medium text-fg-subtle">
              <span>{labels.appliedAt}</span>
              <input type="date" name="appliedAt" defaultValue={day(item.appliedAt)} className="field min-h-8 w-full px-2 py-1 text-xs" />
            </label>
            <label className="space-y-1 text-xs font-medium text-fg-subtle">
              <span>{labels.remindAt}</span>
              <input type="date" name="remindAt" defaultValue={day(item.remindAt)} className="field min-h-8 w-full px-2 py-1 text-xs" />
            </label>
          </div>
          <div className="flex items-center gap-2">
            <button type="submit" disabled={pending} className="btn btn-primary btn-sm">
              {labels.save}
            </button>
            <button
              type="button"
              disabled={pending}
              onClick={() => {
                if (!confirm(labels.deleteConfirm)) return;
                startTransition(async () => {
                  const result = await attempt(() => deleteApplication({ id: item.id }));
                  setError(!result || "error" in result);
                });
              }}
              className="btn btn-ghost-danger btn-sm ml-auto"
            >
              <Trash2 aria-hidden />
              {labels.delete}
            </button>
          </div>
          {error && <ErrorNotice>{labels.failed}</ErrorNotice>}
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
      <button type="button" onClick={() => setOpen(true)} className="btn btn-secondary btn-sm">
        <Plus aria-hidden />
        {labels.add}
      </button>
    );
  }
  const field = "field min-h-9 py-1.5 text-sm sm:w-auto";
  return (
    <form
      className="card flex animate-rise flex-wrap items-end gap-2 p-4"
      onSubmit={(event) => {
        event.preventDefault();
        const formElement = event.currentTarget;
        const form = new FormData(formElement);
        startTransition(async () => {
          const result = await attempt(() =>
            addApplication({ title: String(form.get("title")), company: String(form.get("company")), url: String(form.get("url") ?? "") }),
          );
          const added = !!result && !("error" in result);
          setError(!added);
          if (added) {
            formElement.reset();
            setOpen(false);
          }
        });
      }}
    >
      <p className="section-title w-full">{labels.addTitle}</p>
      <input name="title" required maxLength={200} placeholder={labels.position} aria-label={labels.position} className={field} />
      <input name="company" required maxLength={200} placeholder={labels.company} aria-label={labels.company} className={field} />
      <input name="url" type="url" maxLength={2000} placeholder={labels.url} aria-label={labels.url} className={`${field} min-w-60 flex-1 sm:w-auto`} />
      <button type="submit" disabled={pending} className="btn btn-primary btn-sm">
        {labels.save}
      </button>
      <button type="button" onClick={() => setOpen(false)} className="btn btn-ghost btn-sm">
        {labels.cancel}
      </button>
      {error && <ErrorNotice className="w-full">{labels.failed}</ErrorNotice>}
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
    if (CELEBRATE.includes(status)) celebrate();
    startTransition(async () => {
      setOptimistic({ id, status });
      const result = await attempt(() => moveApplication({ id, status }));
      setFailed(!result || "error" in result);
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
      {failed && <ErrorNotice>{labels.failed}</ErrorNotice>}
      {optimistic.length === 0 && (
        <p className="flex items-center gap-3 rounded-xl border border-dashed border-line-strong p-5 text-sm text-fg-muted">
          <ClipboardList aria-hidden className="size-5 shrink-0 text-fg-subtle" />
          {labels.empty}
        </p>
      )}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-5">
        {STATUSES.map((status) => {
          const column = optimistic.filter((item) => item.status === status);
          const style = COLUMNS[status];
          const Icon = style.icon;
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
              className={`min-h-40 space-y-2 rounded-xl bg-white/[0.02] p-2 ring-1 ring-inset transition-shadow ${over === status ? `ring-2 ${style.over}` : "ring-line"}`}
            >
              <h2 className="flex items-center justify-between gap-2 px-1.5 py-1 text-[0.8125rem] font-medium text-fg">
                <span className="flex items-center gap-2">
                  <Icon aria-hidden className={`size-4 ${style.iconClass}`} strokeWidth={1.75} />
                  {labels.statuses[status]}
                </span>
                <span className="rounded-md bg-white/[0.06] px-1.5 font-mono text-[0.6875rem] tabular-nums text-fg-subtle">{column.length}</span>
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
