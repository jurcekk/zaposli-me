"use server";

import { z } from "zod";
import { isLocale, type Locale } from "@/i18n/config";
import { isServiceError } from "@/lib/ai/client";
import { FetchJobFailure, type FetchJobError } from "@/lib/ats/fetch-job";
import { runAtsCheck } from "@/lib/ats/service";
import { getCurrentUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { getQuota, recordUsage } from "@/lib/usage";

export type AtsError = "auth" | "no_cv" | "quota" | "too_short" | "not_job" | "service" | "failed" | FetchJobError;

export async function checkAts(input: {
  resumeId: string;
  text: string;
  url: string;
  locale: string;
}): Promise<{ error: AtsError } | { checkId: string }> {
  const user = await getCurrentUser();
  if (!user) return { error: "auth" };
  const parsed = z
    .object({
      resumeId: z.uuid(),
      text: z.string().max(30_000),
      url: z.string().max(2000),
      locale: z.string().refine(isLocale).transform((value) => value as Locale),
    })
    .parse(input);
  if (!parsed.text.trim() && !parsed.url.trim()) return { error: "too_short" };
  if (!(await getQuota(user, "ats_check")).allowed) return { error: "quota" };
  try {
    const result = await runAtsCheck(
      await createClient(),
      user.id,
      { resumeId: parsed.resumeId, text: parsed.text.trim() || null, url: parsed.text.trim() ? null : parsed.url.trim() },
      parsed.locale,
    );
    if (!result.checkId) return { error: result.error ?? "failed" };
    await recordUsage(user.id, "ats_check");
    return { checkId: result.checkId };
  } catch (error) {
    if (error instanceof FetchJobFailure) return { error: error.code };
    console.error("ATS check failed", error);
    return { error: isServiceError(error) ? "service" : "failed" };
  }
}
