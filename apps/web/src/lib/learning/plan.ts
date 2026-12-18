import { z } from "zod";
import { mentionsTechnology } from "@/lib/resume/schema";

/** Learning plan: market gaps (pure, from our job data) and the stored plan's shape. */

export const HOURS_PER_WEEK = [3, 5, 10, 20] as const;

export type MarketTech = { technology: string; jobs: number };
export type MarketSkill = { technology: string; share: number };

/** Splits the field's most requested technologies into ones the CV shows and ones it doesn't. */
export function marketGaps(cvText: string, technologies: MarketTech[], totalJobs: number) {
  const share = (jobs: number) => (totalJobs > 0 ? Math.round((jobs / totalJobs) * 100) : 0);
  const have: MarketSkill[] = [];
  const missing: MarketSkill[] = [];
  for (const { technology, jobs } of technologies) {
    (mentionsTechnology(cvText, technology) ? have : missing).push({ technology, share: share(jobs) });
  }
  return { have, missing };
}

/** Market share for a skill the model named, matched to our technology list loosely ("React.js" ~ "React"). */
export function shareFor(skill: string, market: MarketSkill[]): number | null {
  const key = (value: string) => value.toLowerCase().replace(/\.js$|[\s.\-_]/g, "");
  return market.find((item) => key(item.technology) === key(skill))?.share ?? null;
}

const Resource = z.object({ name: z.string(), kind: z.enum(["docs", "course", "book", "practice", "community"]) });

export const LearningPlan = z.object({
  target: z.object({ category: z.string(), seniority: z.string(), goal: z.string().nullable() }),
  hoursPerWeek: z.number(),
  market: z.object({ scope: z.string().nullable(), jobs: z.number(), have: z.array(z.object({ technology: z.string(), share: z.number() })), missing: z.array(z.object({ technology: z.string(), share: z.number() })) }),
  summary: z.string(),
  strengths: z.array(z.string()),
  gaps: z.array(z.object({ skill: z.string(), why: z.string(), priority: z.enum(["high", "medium", "low"]), share: z.number().nullable() })),
  steps: z.array(z.object({ title: z.string(), weeks: z.number(), goal: z.string(), topics: z.array(z.string()), resources: z.array(Resource), doneWhen: z.string() })),
  projects: z.array(
    z.object({ title: z.string(), pitch: z.string(), skills: z.array(z.string()), features: z.array(z.string()), stretch: z.string().nullable(), shows: z.string() }),
  ),
});
export type LearningPlan = z.infer<typeof LearningPlan>;
