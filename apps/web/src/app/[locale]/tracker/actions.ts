"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { getDb } from "@/lib/db";
import { appliedAtFor, STATUSES } from "@/lib/tracker/board";
import { trackJobFor } from "@/lib/tracker/service";

type Result = { error: "failed" } | { ok: true; id?: string };

function done(changed: boolean, id?: string): Result {
  if (!changed) return { error: "failed" };
  refresh();
  return { ok: true, id };
}

/** Adds a job from our listings, linked to the CV and letter made for it (if any). */
export async function trackJob(input: { jobId: string }): Promise<Result> {
  const { jobId } = z.object({ jobId: z.uuid() }).parse(input);
  try {
    const card = await trackJobFor(jobId);
    return card ? done(true, card.id) : { error: "failed" };
  } catch (error) {
    console.error("Tracking the job failed", error);
    return { error: "failed" };
  }
}

/** Adds a job from elsewhere (LinkedIn, a friend's tip…). */
export async function addApplication(input: { title: string; company: string; url: string }): Promise<Result> {
  const parsed = z
    .object({
      title: z.string().trim().min(1).max(200),
      company: z.string().trim().min(1).max(200),
      url: z.union([z.literal(""), z.url({ protocol: /^https?$/ }).max(2000)]),
    })
    .safeParse(input);
  if (!parsed.success) return { error: "failed" };
  const card = (await getDb()).insert("applications", {
    title: parsed.data.title,
    company_name: parsed.data.company,
    url: parsed.data.url || null,
  });
  return done(true, card.id);
}

export async function moveApplication(input: { id: string; status: string }): Promise<Result> {
  const { id, status } = z.object({ id: z.uuid(), status: z.enum(STATUSES) }).parse(input);
  const db = await getDb();
  const current = db.get<{ applied_at: string | null }>("select applied_at from applications where id = ?", id);
  if (!current) return { error: "failed" };
  return done(db.update("applications", { status, applied_at: appliedAtFor(status, current.applied_at, new Date()) }, "id = ?", id) > 0);
}

export async function updateApplication(input: { id: string; notes: string; remindAt: string; appliedAt: string }): Promise<Result> {
  const date = z.union([z.literal(""), z.iso.date()]);
  const parsed = z.object({ id: z.uuid(), notes: z.string().max(5000), remindAt: date, appliedAt: date }).safeParse(input);
  if (!parsed.success) return { error: "failed" };
  // Dates from <input type="date">: noon UTC keeps the same calendar day in Belgrade
  const day = (value: string) => (value ? `${value}T12:00:00.000Z` : null);
  const changed = (await getDb()).update(
    "applications",
    { notes: parsed.data.notes.trim() || null, remind_at: day(parsed.data.remindAt), applied_at: day(parsed.data.appliedAt) },
    "id = ?",
    parsed.data.id,
  );
  return done(changed > 0);
}

export async function deleteApplication(input: { id: string }): Promise<Result> {
  const { id } = z.object({ id: z.uuid() }).parse(input);
  return done((await getDb()).run("delete from applications where id = ?", id) > 0);
}
