"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { isLocale, type Locale } from "@/i18n/config";
import { aiErrorCode } from "@/lib/ai/client";
import { getCurrentUser } from "@/lib/auth";
import { matchOneJob, refreshMatches } from "@/lib/matching/service";
import { createClient } from "@/lib/supabase/server";
import { recordUsage } from "@/lib/usage";

export type MatchActionResult = { error: "auth" | "no_key" | "service" | "failed" } | { scored: number } | undefined;

const locale = z.string().refine(isLocale).transform((value) => value as Locale);

function failure(error: unknown) {
  console.error("Matching failed", error);
  return { error: aiErrorCode(error) };
}

/** Scores up to 10 new jobs for the user's primary CV. */
export async function findMatches(input: { locale: string }): Promise<MatchActionResult> {
  const user = await getCurrentUser();
  if (!user) return { error: "auth" };
  const parsed = z.object({ locale }).parse(input);
  try {
    const { scored } = await refreshMatches(await createClient(), user.id, parsed.locale, 10);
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
  try {
    const scored = await matchOneJob(await createClient(), user.id, parsed.jobId, parsed.locale);
    await recordUsage(user.id, "match", scored);
    refresh();
  } catch (error) {
    return failure(error);
  }
}
