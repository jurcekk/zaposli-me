"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { primaryResume } from "@/lib/matching/service";
import { createClient } from "@/lib/supabase/server";
import { appliedAtFor, STATUSES } from "@/lib/tracker/board";

type Result = { error: "auth" | "failed" } | { ok: true; id?: string };

async function signedIn() {
  const user = await getCurrentUser();
  return user ? { user, supabase: await createClient() } : null;
}

function done(error: { message: string } | null, id?: string): Result {
  if (error) {
    console.error("Tracker update failed", error);
    return { error: "failed" };
  }
  refresh();
  return { ok: true, id };
}

/** Adds a job from our listings, linked to the CV and letter made for it (if any). */
export async function trackJob(input: { jobId: string }): Promise<Result> {
  const session = await signedIn();
  if (!session) return { error: "auth" };
  const { jobId } = z.object({ jobId: z.uuid() }).parse(input);
  const { user, supabase } = session;

  const { data: existing } = await supabase.from("applications").select("id").eq("job_id", jobId).maybeSingle();
  if (existing) return { ok: true, id: existing.id };
  const { data: job } = await supabase.from("jobs").select("id, title, company_name, job_links(url)").eq("id", jobId).maybeSingle();
  if (!job) return { error: "failed" };

  const resume = await primaryResume(supabase, user.id);
  const [{ data: version }, { data: letter }] = await Promise.all([
    resume
      ? supabase.from("resume_versions").select("id").eq("resume_id", resume.id).eq("job_id", jobId).order("created_at", { ascending: false }).limit(1).maybeSingle()
      : Promise.resolve({ data: null }),
    supabase.from("cover_letters").select("id").eq("job_id", jobId).order("created_at", { ascending: false }).limit(1).maybeSingle(),
  ]);
  const { data, error } = await supabase
    .from("applications")
    .insert({
      user_id: user.id,
      job_id: job.id,
      title: job.title,
      company_name: job.company_name,
      url: job.job_links[0]?.url ?? null,
      resume_version_id: version?.id ?? null,
      cover_letter_id: letter?.id ?? null,
    })
    .select("id")
    .single();
  return done(error, data?.id);
}

/** Adds a job from elsewhere (LinkedIn, a friend's tip…). */
export async function addApplication(input: { title: string; company: string; url: string }): Promise<Result> {
  const session = await signedIn();
  if (!session) return { error: "auth" };
  const parsed = z
    .object({
      title: z.string().trim().min(1).max(200),
      company: z.string().trim().min(1).max(200),
      url: z.union([z.literal(""), z.url({ protocol: /^https?$/ }).max(2000)]),
    })
    .safeParse(input);
  if (!parsed.success) return { error: "failed" };
  const { error } = await session.supabase.from("applications").insert({
    user_id: session.user.id,
    title: parsed.data.title,
    company_name: parsed.data.company,
    url: parsed.data.url || null,
  });
  return done(error);
}

export async function moveApplication(input: { id: string; status: string }): Promise<Result> {
  const session = await signedIn();
  if (!session) return { error: "auth" };
  const { id, status } = z.object({ id: z.uuid(), status: z.enum(STATUSES) }).parse(input);
  const { data: current } = await session.supabase.from("applications").select("applied_at").eq("id", id).maybeSingle();
  if (!current) return { error: "failed" };
  const { error } = await session.supabase
    .from("applications")
    .update({ status, applied_at: appliedAtFor(status, current.applied_at, new Date()), updated_at: new Date().toISOString() })
    .eq("id", id); // RLS: only the owner's rows
  return done(error);
}

export async function updateApplication(input: { id: string; notes: string; remindAt: string; appliedAt: string }): Promise<Result> {
  const session = await signedIn();
  if (!session) return { error: "auth" };
  const date = z.union([z.literal(""), z.iso.date()]);
  const parsed = z.object({ id: z.uuid(), notes: z.string().max(5000), remindAt: date, appliedAt: date }).safeParse(input);
  if (!parsed.success) return { error: "failed" };
  // Dates from <input type="date">: noon UTC keeps the same calendar day in Belgrade
  const day = (value: string) => (value ? `${value}T12:00:00Z` : null);
  const { error } = await session.supabase
    .from("applications")
    .update({
      notes: parsed.data.notes.trim() || null,
      remind_at: day(parsed.data.remindAt),
      reminded_at: null, // a new date gets its own email
      applied_at: day(parsed.data.appliedAt),
      updated_at: new Date().toISOString(),
    })
    .eq("id", parsed.data.id);
  return done(error);
}

export async function deleteApplication(input: { id: string }): Promise<Result> {
  const session = await signedIn();
  if (!session) return { error: "auth" };
  const { id } = z.object({ id: z.uuid() }).parse(input);
  const { error } = await session.supabase.from("applications").delete().eq("id", id);
  return done(error);
}
