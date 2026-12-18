import "server-only";
import { zodTextFormat } from "openai/helpers/zod";
import { z } from "zod";
import type { Locale } from "@/i18n/config";
import { MODELS, openai, SERBIAN_STYLE } from "@/lib/ai/client";

const LANGUAGE_NAMES: Record<Locale, string> = { sr: "Serbian (Latin script)", en: "English" };

export const MatchOutput = z.object({
  requirements: z
    .array(z.object({ requirement: z.string(), met: z.enum(["yes", "partly", "no"]) }))
    .describe("The job's main requirements (at most 8, must-haves first) and whether the CV shows each"),
  seniority_fit: z.enum(["below", "fits", "above"]).describe("The person's level compared with the job's"),
  score: z.number().describe("Whole number 0-100 following the rubric, decided after the requirements"),
  verdict: z.string().describe("One sentence: how well the person fits and the main reason"),
  matched: z
    .array(z.string())
    .describe("Up to 6 short, concrete items the CV shows that the job asks for (skills, experience, domain)"),
  missing: z.array(z.string()).describe("Up to 6 short items the job wants that the CV doesn't show"),
  tips: z
    .array(z.string())
    .describe("Up to 3 tips to improve the chances: what to emphasize from real experience, or what to learn"),
});
export type MatchOutput = z.infer<typeof MatchOutput>;

const MATCH_PROMPT = `You are an IT recruiter in Serbia comparing a candidate's CV with one job posting.
Go through the job's main requirements first, then score the fit from 0 to 100:
- 85-100: meets every must-have and the level fits; ready to apply.
- 70-84: meets most must-haves; the gaps are small or learnable quickly.
- 50-69: meets some must-haves; noticeable gaps in key technologies or experience.
- 0-49: different field or level, or most must-haves are missing.
Judge only from what the CV shows; related experience counts partly (e.g. Vue for a React role).
Matched and missing items are concrete skills, experience or domain knowledge from the posting; leave out
generic items anyone could claim, such as teamwork, attending meetings or "works on software".
Tips must never suggest claiming skills or experience the CV doesn't show; suggest how to present real
experience better, or what to learn.`;

export type MatchJob = {
  title: string;
  company_name: string;
  seniority: string;
  category: string;
  technologies: string[];
  summary: string | null;
  requirements: string[];
  nice_to_have: string[];
  responsibilities: string[];
};

export async function scoreMatch(job: MatchJob, cvText: string, locale: Locale): Promise<MatchOutput> {
  const posting = [
    `${job.title} at ${job.company_name} (level: ${job.seniority}, field: ${job.category})`,
    job.summary ?? "",
    `Technologies: ${job.technologies.join(", ")}`,
    `Requirements:\n- ${job.requirements.join("\n- ")}`,
    job.nice_to_have.length ? `Nice to have:\n- ${job.nice_to_have.join("\n- ")}` : "",
    job.responsibilities.length ? `Responsibilities:\n- ${job.responsibilities.join("\n- ")}` : "",
  ]
    .filter(Boolean)
    .join("\n");

  const response = await openai().responses.parse({
    model: MODELS.fast,
    instructions: `${MATCH_PROMPT}\n${SERBIAN_STYLE}`,
    input: [
      `Write verdict, matched, missing and tips in ${LANGUAGE_NAMES[locale]}.`,
      `Job posting:\n"""\n${posting}\n"""`,
      `CV:\n"""\n${cvText.slice(0, 12_000)}\n"""`,
    ].join("\n\n"),
    text: { format: zodTextFormat(MatchOutput, "job_match") },
  });
  if (!response.output_parsed) throw new Error("The model returned no match");
  const result = response.output_parsed;
  return {
    ...result,
    score: Math.min(100, Math.max(0, Math.round(result.score))),
    matched: result.matched.slice(0, 6),
    missing: result.missing.slice(0, 6),
    tips: result.tips.slice(0, 3),
  };
}
