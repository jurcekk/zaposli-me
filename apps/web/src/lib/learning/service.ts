import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getDictionary } from "@/i18n";
import type { Locale } from "@/i18n/config";
import { writeLearningPlan } from "@/lib/ai/learning";
import type { Database, Json } from "@/lib/database.types";
import type { JobCategory, Seniority } from "@/lib/jobs";
import { marketTechnologies } from "@/lib/resume/service";
import { mentionsTechnology, ResumeData } from "@/lib/resume/schema";
import { resumeText } from "@/lib/tailor/changes";
import { marketGaps, shareFor, type LearningPlan } from "./plan";

/** Builds a learning plan for the CV and target role, stores it and returns its id. */
export async function createLearningPlan(
  supabase: SupabaseClient<Database>,
  userId: string,
  input: { resumeId: string; category: JobCategory; seniority: Seniority; goal: string | null; hoursPerWeek: number; locale: Locale },
): Promise<string | null> {
  const { data: resume } = await supabase.from("resumes").select("id, data").eq("id", input.resumeId).maybeSingle();
  if (!resume) return null;
  const cvText = resumeText(ResumeData.parse(resume.data));
  const market = await marketTechnologies(input.category);
  const gaps = marketGaps(cvText, market.technologies, market.jobs);
  const dict = await getDictionary(input.locale);

  const output = await writeLearningPlan({
    cvText,
    targetRole: dict.category[input.category],
    seniority: input.seniority,
    goal: input.goal,
    hoursPerWeek: input.hoursPerWeek,
    market: { scope: market.scope, jobs: market.jobs, ...gaps },
    locale: input.locale,
  });

  const allMarket = [...gaps.have, ...gaps.missing];
  const plan: LearningPlan = {
    target: { category: input.category, seniority: input.seniority, goal: input.goal },
    hoursPerWeek: input.hoursPerWeek,
    market: { scope: market.scope, jobs: market.jobs, ...gaps },
    summary: output.summary,
    strengths: output.strengths,
    // A "gap" the CV already names would be wrong advice
    gaps: output.gaps
      .filter((gap) => !mentionsTechnology(cvText, gap.skill))
      .map((gap) => ({ ...gap, share: shareFor(gap.skill, allMarket) })),
    steps: output.steps.map(({ done_when, ...step }) => ({ ...step, weeks: Math.min(Math.max(step.weeks, 1), 12), doneWhen: done_when })),
    projects: output.projects.slice(0, 5),
  };
  console.info("Learning plan", { gaps: plan.gaps.length, dropped: output.gaps.length - plan.gaps.length, steps: plan.steps.length, projects: plan.projects.length });

  const { data, error } = await supabase
    .from("learning_plans")
    .insert({ user_id: userId, resume_id: resume.id, target_role: `${input.category}/${input.seniority}`, plan: plan as unknown as NonNullable<Json> })
    .select("id")
    .single();
  if (error) throw new Error(`Failed to save the learning plan: ${error.message}`);
  return data.id;
}
