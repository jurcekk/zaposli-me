"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { isLocale, type Locale } from "@/i18n/config";
import { isServiceError } from "@/lib/ai/client";
import { getCurrentUser } from "@/lib/auth";
import { CATEGORIES, SENIORITIES } from "@/lib/jobs";
import { createLearningPlan } from "@/lib/learning/service";
import { HOURS_PER_WEEK, LearningPlan } from "@/lib/learning/plan";
import { createClient } from "@/lib/supabase/server";
import { getQuota, recordUsage } from "@/lib/usage";

export type LearnError = "auth" | "quota" | "service" | "failed";

export async function createPlan(input: {
  resumeId: string;
  category: string;
  seniority: string;
  goal: string;
  hours: number;
  locale: string;
}): Promise<{ error: LearnError } | { planId: string }> {
  const user = await getCurrentUser();
  if (!user) return { error: "auth" };
  const parsed = z
    .object({
      resumeId: z.uuid(),
      category: z.enum(CATEGORIES),
      seniority: z.enum(SENIORITIES),
      goal: z.string().trim().max(500),
      hours: z.number().refine((value) => (HOURS_PER_WEEK as readonly number[]).includes(value)),
      locale: z.string().refine(isLocale).transform((value) => value as Locale),
    })
    .parse(input);
  if (!(await getQuota(user, "learning_plan")).allowed) return { error: "quota" };
  try {
    const planId = await createLearningPlan(await createClient(), user.id, {
      resumeId: parsed.resumeId,
      category: parsed.category,
      seniority: parsed.seniority,
      goal: parsed.goal || null,
      hoursPerWeek: parsed.hours,
      locale: parsed.locale,
    });
    if (!planId) return { error: "failed" };
    await recordUsage(user.id, "learning_plan");
    return { planId };
  } catch (error) {
    console.error("Learning plan failed", error);
    return { error: isServiceError(error) ? "service" : "failed" };
  }
}

/** Marks a step done or not done. */
export async function toggleStep(input: { planId: string; step: number; done: boolean }): Promise<{ ok: boolean }> {
  const user = await getCurrentUser();
  if (!user) return { ok: false };
  const { planId, step, done } = z.object({ planId: z.uuid(), step: z.number().int().min(0), done: z.boolean() }).parse(input);
  const supabase = await createClient();
  const { data: row } = await supabase.from("learning_plans").select("plan, completed_steps").eq("id", planId).maybeSingle();
  if (!row || step >= LearningPlan.parse(row.plan).steps.length) return { ok: false };
  const steps = new Set(row.completed_steps);
  if (done) steps.add(step);
  else steps.delete(step);
  const { error } = await supabase
    .from("learning_plans")
    .update({ completed_steps: [...steps].sort((a, b) => a - b) })
    .eq("id", planId);
  if (error) console.error("Saving plan progress failed", error);
  refresh();
  return { ok: !error };
}

export async function deletePlan(input: { planId: string }): Promise<{ ok: boolean }> {
  const user = await getCurrentUser();
  if (!user) return { ok: false };
  const { planId } = z.object({ planId: z.uuid() }).parse(input);
  const { error } = await (await createClient()).from("learning_plans").delete().eq("id", planId);
  return { ok: !error };
}
