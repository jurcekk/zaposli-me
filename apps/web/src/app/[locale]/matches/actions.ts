"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { isLocale, type Locale } from "@/i18n/config";
import { isServiceError } from "@/lib/ai/client";
import { getCurrentUser } from "@/lib/auth";
import { matchOneJob, refreshMatches } from "@/lib/matching/service";
import { createClient } from "@/lib/supabase/server";
import { getQuota, recordUsage } from "@/lib/usage";

export type MatchActionResult = { error: "auth" | "quota" | "service" | "failed" } | { scored: number } | undefined;

const locale = z.string().refine(isLocale).transform((value) => value as Locale);

function failure(error: unknown) {
  console.error("Matching failed", error);
  return { error: isServiceError(error) ? ("service" as const) : ("failed" as const) };
}

/** Scores up to 10 new jobs for the user's primary CV. */
export async function findMatches(input: { locale: string }): Promise<MatchActionResult> {
  const user = await getCurrentUser();
  if (!user) return { error: "auth" };
  const parsed = z.object({ locale }).parse(input);
  const quota = await getQuota(user, "match");
  if (!quota.allowed) return { error: "quota" };
  try {
    const { scored } = await refreshMatches(await createClient(), user.id, parsed.locale, Math.min(10, quota.remaining));
    await recordUsage(user.id, "match", scored);
    refresh();
    return { scored };
  } catch (error) {
    return failure(error);
  }
}

/** Scores one job for the user's primary CV (from the job page). */
export async function checkJobMatch(input: { jobId: string; locale: string }): Promise<MatchActionResult> {
  const user = await getCurrentUser();
  if (!user) return { error: "auth" };
  const parsed = z.object({ jobId: z.uuid(), locale }).parse(input);
  if (!(await getQuota(user, "match")).allowed) return { error: "quota" };
  try {
    const scored = await matchOneJob(await createClient(), user.id, parsed.jobId, parsed.locale);
    await recordUsage(user.id, "match", scored);
    refresh();
  } catch (error) {
    return failure(error);
  }
}
