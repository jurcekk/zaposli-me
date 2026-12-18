import "server-only";
import { zodTextFormat } from "openai/helpers/zod";
import { z } from "zod";
import type { Locale } from "@/i18n/config";
import { MODELS, openai, SERBIAN_STYLE } from "@/lib/ai/client";
import { REVIEW_CATEGORIES, type CheckResult } from "@/lib/resume/checks";
import { ParsedResume } from "@/lib/resume/schema";

const LANGUAGE_NAMES: Record<Locale, string> = { sr: "Serbian (Latin script)", en: "English" };

// -- Parsing ----------------------------------------------------------------------------
const PARSE_PROMPT = `You convert the text of a CV into structured data.
Copy the CV's own words: do not translate, shorten, fix or improve anything, and do not add anything that is not in
the text. Keep one bullet per item as written. If the text came from a PDF, lines may be broken or columns mixed:
put each piece where it belongs. Leave a value null (or a list empty) when the CV doesn't state it.`;

export async function parseResume(text: string): Promise<ParsedResume> {
  const response = await openai().responses.parse({
    model: MODELS.fast,
    instructions: PARSE_PROMPT,
    input: text,
    text: { format: zodTextFormat(ParsedResume, "parsed_resume") },
  });
  if (!response.output_parsed) throw new Error("The model returned no parsed CV");
  return response.output_parsed;
}

// -- Review -------------------------------------------------------------------------------
const CategoryScore = z.object({
  assessment: z.string().describe("1-2 sentences on what decides this score, written before choosing it"),
  score: z.number().describe("Whole number from 1 to 5, following the rubric"),
});

export const ReviewOutput = z.object({
  scores: z.object({
    ats_format: CategoryScore,
    impact: CategoryScore,
    market_skills: CategoryScore,
    local_conventions: CategoryScore,
  }),
  strengths: z.array(z.string()).describe("2-4 things the CV already does well, specific to this CV"),
  suggestions: z
    .array(
      z.object({
        category: z.enum(REVIEW_CATEGORIES),
        priority: z.enum(["high", "medium", "low"]),
        issue: z.string().describe("What to change and why it matters, 1-2 sentences"),
        before: z.string().nullable().describe("Exact excerpt from the CV this is about, or null"),
        after: z
          .string()
          .nullable()
          .describe(
            "Improved version of 'before' using only facts from the CV; [placeholders] for numbers to fill in. " +
              "Null when the advice is not a rewrite (e.g. 'keep it as it is').",
          ),
      }),
    )
    .describe("5-10 suggestions, most impactful first"),
});
export type ReviewOutput = z.infer<typeof ReviewOutput>;

const REVIEW_PROMPT = `You are a senior IT recruiter in Serbia who has screened thousands of CVs for local companies and
for foreign companies hiring in Serbia. Review the CV for the role it targets and score four categories from 1 to 5.

Rubric (be strict and consistent; 3 means "average CV on the Serbian IT market"):
- ats_format: structure an applicant tracking system and a recruiter can scan. 5: clear standard sections, consistent
  dates, contact and profile links, 1-2 pages. 3: readable but with gaps (missing dates, dense blocks, 3 pages).
  1: no structure, no contact, or unreadable.
- impact: achievements rather than duties. 5: most bullets show results with numbers, scope or effect and start with
  strong verbs. 3: mostly duties with a few results. 1: only vague duties or a list of technologies.
- market_skills: fit between the CV's skills and what Serbian employers ask for in this field (market data below).
  5: covers most top technologies for the role and shows them in experience. 3: covers some, or only lists them.
  1: skills don't match the field or are missing.
- local_conventions: Serbian specifics. Never include JMBG (personal ID number). Birth date, marital status,
  nationality, a full home address and a photo are common in older Serbian CVs, but IT companies, especially
  international ones, don't expect them; city is enough. English is the norm for IT CVs in Serbia (Serbian is
  fine for local companies); don't mix languages. Use the deterministic checks below as facts.

Suggestions: concrete and specific to this CV, quoting it in "before". Never invent experience, employers, numbers
or skills: when a number would help, write a [placeholder] such as [X%] for the person to fill in. Don't repeat the
same advice for several bullets; give one example and say it applies elsewhere.`;

export type ReviewInput = {
  text: string;
  cvLanguage: "sr" | "en";
  roleCategory: string;
  seniority: string;
  checks: CheckResult[];
  market: { technology: string; jobs: number }[];
  marketJobs: number;
  locale: Locale;
};

function describeChecks(checks: CheckResult[]): string {
  return checks
    .map((check) => `- ${check.key}: ${check.status}${check.value !== undefined ? ` (${JSON.stringify(check.value)})` : ""}`)
    .join("\n");
}

export async function reviewResume(input: ReviewInput): Promise<ReviewOutput> {
  const market = input.market.length
    ? input.market.map((item) => `${item.technology} (${item.jobs})`).join(", ")
    : "not enough data";
  const prompt = [
    `Write assessments, strengths and issues in ${LANGUAGE_NAMES[input.locale]}.`,
    `Write "before" and "after" in the CV's language: ${LANGUAGE_NAMES[input.cvLanguage]}.`,
    `Target role: ${input.roleCategory}, level: ${input.seniority}.`,
    `Market: most requested technologies in ${input.marketJobs} active ${input.roleCategory} jobs in Serbia (job count): ${market}`,
    `Deterministic checks (length is in pages; quantified is the % of bullets with numbers):\n${describeChecks(input.checks)}`,
    `CV text:\n"""\n${input.text}\n"""`,
  ].join("\n\n");

  const response = await openai().responses.parse({
    model: MODELS.smart,
    instructions: `${REVIEW_PROMPT}\n${SERBIAN_STYLE}`,
    input: prompt,
    text: { format: zodTextFormat(ReviewOutput, "cv_review") },
  });
  if (!response.output_parsed) throw new Error("The model returned no review");
  return response.output_parsed;
}

export function clampScore(value: number, cap: number): number {
  return Math.min(cap, Math.max(1, Math.round(value)));
}
