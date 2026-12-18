import "server-only";
import { zodTextFormat } from "openai/helpers/zod";
import { z } from "zod";
import type { Locale } from "@/i18n/config";
import { MODELS, openai, SERBIAN_STYLE } from "@/lib/ai/client";

const LANGUAGE_NAMES: Record<Locale, string> = { sr: "Serbian (Latin script)", en: "English" };

export const AtsOutput = z.object({
  is_job_posting: z.boolean().describe("false if the text is not a job posting"),
  job_title: z.string().nullable(),
  company: z.string().nullable(),
  keywords: z
    .array(
      z.object({
        keyword: z.string().describe("As written in the posting, 1-4 words"),
        importance: z.enum(["must", "nice"]),
        in_cv: z.enum(["yes", "related", "no"]).describe("yes: the CV names it; related: the CV shows it in other words; no"),
        where: z.string().nullable().describe("Short quote from the CV for yes/related, else null"),
      }),
    )
    .describe("15-25 keywords an applicant tracking system would search for, must-haves first"),
  tips: z.array(z.string()).describe("Up to 5 concrete tips for this posting"),
});
export type AtsOutput = z.infer<typeof AtsOutput>;

const ATS_PROMPT = `You check a CV against a job posting the way an applicant tracking system (ATS) does.
List the keywords the ATS would search for: technologies, tools, methods, certifications, domain terms and
the job title, written exactly as in the posting. Skip soft skills and generic words ("team", "motivated").
For each, say whether the CV names it, shows it in other words, or doesn't show it.
Tips: how to get the CV past the ATS for this posting, e.g. use the posting's exact term where the CV says
the same thing in other words. Never suggest adding skills or experience the CV doesn't show.`;

export async function analyzeAts(jobText: string, cvText: string, locale: Locale): Promise<AtsOutput> {
  const response = await openai().responses.parse({
    model: MODELS.fast,
    instructions: `${ATS_PROMPT}\n${SERBIAN_STYLE}`,
    input: [
      `Write tips in ${LANGUAGE_NAMES[locale]}; keywords as in the posting.`,
      `Job posting:\n"""\n${jobText.slice(0, 20_000)}\n"""`,
      `CV:\n"""\n${cvText.slice(0, 12_000)}\n"""`,
    ].join("\n\n"),
    text: { format: zodTextFormat(AtsOutput, "ats_check") },
  });
  if (!response.output_parsed) throw new Error("The model returned no ATS check");
  return response.output_parsed;
}
