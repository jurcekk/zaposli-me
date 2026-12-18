import "server-only";
import { zodTextFormat } from "openai/helpers/zod";
import { z } from "zod";
import type { Locale } from "@/i18n/config";
import { MODELS, openai, SERBIAN_STYLE } from "@/lib/ai/client";
import type { MarketSkill } from "@/lib/learning/plan";

const LANGUAGE_NAMES: Record<Locale, string> = { sr: "Serbian (Latin script)", en: "English" };

export const LearningOutput = z.object({
  summary: z.string().describe("2-3 sentences: where the CV stands for the target role, plainly"),
  strengths: z.array(z.string()).describe("2-4 strengths the CV actually shows that carry over to the target role"),
  gaps: z
    .array(
      z.object({
        skill: z.string().describe("One technology, tool or practice, 1-4 words, named as in the market data when it is there"),
        why: z.string().describe("One sentence: why it matters for this role in Serbia, citing the market data when it applies"),
        priority: z.enum(["high", "medium", "low"]),
      }),
    )
    .describe("3-8 gaps, most important first; only things the CV does not show"),
  steps: z
    .array(
      z.object({
        title: z.string(),
        weeks: z.number().int().describe("1-6"),
        goal: z.string().describe("What the person can do after this step"),
        topics: z.array(z.string()).describe("3-6 concrete topics"),
        resources: z
          .array(z.object({ name: z.string(), kind: z.enum(["docs", "course", "book", "practice", "community"]) }))
          .describe("1-3 well-known resources, by name only, no URLs"),
        done_when: z.string().describe("A concrete, checkable result"),
      }),
    )
    .describe("4-7 steps in order, sized to the hours per week"),
  projects: z
    .array(
      z.object({
        title: z.string(),
        pitch: z.string().describe("1-2 sentences: what it is and who would use it"),
        skills: z.array(z.string()).describe("Technologies it practices, gaps first"),
        features: z.array(z.string()).describe("3-5 features that make it more than a tutorial"),
        stretch: z.string().nullable().describe("One optional harder extension"),
        shows: z.string().describe("One sentence: what it proves to a Serbian IT employer"),
      }),
    )
    .describe("3-5 portfolio projects"),
});
export type LearningOutput = z.infer<typeof LearningOutput>;

const PROMPT = `You are a career coach for IT people in Serbia. From a CV, a target role and data on what
Serbian IT job postings for that role ask for, write a learning plan and portfolio project ideas.

Rules:
- Base gaps on the market data first: technologies many postings ask for that the CV does not show. Add
  role essentials the data can't capture (e.g. testing, system design for senior roles) only when the CV
  doesn't show them. Never list as a gap something the CV already shows.
- Weigh the market share against the person's stack: what complements it (cloud, containers, CI/CD,
  databases, testing, architecture) comes first. A second programming language or a competing framework
  (e.g. Python for a Java developer) is "low" priority and not an early step, unless the goal asks for it.
- One technology or practice per gap ("Docker", not "Docker/Kubernetes").
- Strengths only from what the CV says. Don't invent experience.
- Size the plan to the hours per week: total weeks should be realistic (about 6-20).
- Resources: name only resources you are sure exist and are well known (official documentation, major
  free courses, classic books). No URLs. Prefer free ones.
- Projects: realistic for one person in a few weeks, each practicing several gaps, not tutorial clones
  (no plain to-do apps or weather apps). Local context (Serbian public data, local services) is welcome
  where it is natural.
- Be concrete and brief; no motivational filler.`;

export async function writeLearningPlan(input: {
  cvText: string;
  targetRole: string;
  seniority: string;
  goal: string | null;
  hoursPerWeek: number;
  market: { scope: string | null; jobs: number; have: MarketSkill[]; missing: MarketSkill[] };
  locale: Locale;
}): Promise<LearningOutput> {
  const list = (items: MarketSkill[]) => items.map((item) => `${item.technology} (${item.share}%)`).join(", ") || "none";
  const response = await openai().responses.parse({
    model: MODELS.smart,
    instructions: `${PROMPT}\n${SERBIAN_STYLE}`,
    input: [
      `Write everything in ${LANGUAGE_NAMES[input.locale]}; keep technology names as they are.`,
      `Target role: ${input.targetRole}, level: ${input.seniority}.`,
      input.goal ? `The person's goal, in their words: """${input.goal}"""` : "",
      `Time available: ${input.hoursPerWeek} hours per week.`,
      `Market data: ${input.market.jobs} active Serbian IT postings ${input.market.scope ? `in this field` : "across all fields (too few in this field)"}; share of postings asking for each technology.`,
      `The CV shows: ${list(input.market.have)}`,
      `The CV does not show: ${list(input.market.missing)}`,
      `CV:\n"""\n${input.cvText.slice(0, 12_000)}\n"""`,
    ]
      .filter(Boolean)
      .join("\n\n"),
    text: { format: zodTextFormat(LearningOutput, "learning_plan") },
  });
  if (!response.output_parsed) throw new Error("The model returned no learning plan");
  return response.output_parsed;
}
