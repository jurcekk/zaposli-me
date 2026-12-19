import "server-only";
import { z } from "zod";
import type { Locale } from "@/i18n/config";
import { MODELS } from "@/lib/ai/client";
import { generate, type AiProgress } from "@/lib/ai/structured";
import type { MatchJob } from "@/lib/ai/match";
import type { ResumeData } from "@/lib/resume/schema";

const LANGUAGE_NAMES: Record<Locale, string> = { sr: "Serbian (Latin script)", en: "English" };

const Rewrite = z.object({ after: z.string(), reason: z.string().describe("Why this helps for this job, one sentence") });

export const TailorOutput = z.object({
  headline: Rewrite.nullable().describe("New professional title under the name, or null to keep it"),
  summary: Rewrite.nullable().describe("New profile paragraph aimed at this job, or null to keep it"),
  bullets: z
    .array(Rewrite.extend({ id: z.string().describe('Bullet id from the CV, e.g. "0.2"') }))
    .describe("Rewritten experience bullets, at most 8, most important first"),
  add_skills: z
    .array(
      z.object({
        skill: z.string().describe("Skill or technology as the job names it"),
        evidence: z.string().nullable().describe("Exact quote from the CV that shows the person has it, or null"),
      }),
    )
    .describe("Up to 6 skills the job asks for that the CV's skills section doesn't list"),
});
export type TailorOutput = z.infer<typeof TailorOutput>;

const TAILOR_PROMPT = `You tailor a candidate's CV to one job posting, for the Serbian IT job market.
Propose edits that make the CV's real, relevant experience stand out for this job:
- Rewrite bullets that are relevant to the job so they lead with what the job cares about, using the job's
  words where they mean exactly what the CV already says (a technology the CV doesn't name is a new
  claim, even if it's likely). Start with a
  strong verb; keep about the same length. Skip bullets that are already good or unrelated.
- Headline: only if a truthful title closer to the job's wording fits the CV; never raise the level.
- Summary: 2-4 sentences about the person that bring forward what this job needs, built only from facts
  in the CV. It describes the person; never mention the job, the company or "this position".
- add_skills: tools, languages, frameworks or methods (1-3 words, named as the job names them) that the job
  asks for and the CV's skills section doesn't list. Not degrees, years of experience, duties or soft
  skills. List them even when the CV doesn't show them: the person sees each one and adds it only if
  it's true, so this list is the one place where things the CV lacks belong. Quote the CV as evidence when
  it shows the skill elsewhere (e.g. in a bullet); otherwise null.
- Serbian text must not reveal or assume the person's gender: write bullets as noun phrases ("Razvoj
  backend servisa u Javi", "Održavanje…") and avoid gendered past-tense verbs (razvijao/razvijala,
  završio/završila) and gendered adjectives; keep job titles as the CV writes them.
In the headline, summary and bullets, never invent anything: no technologies, tools, numbers, employers,
titles, duties or results that the CV doesn't show. If a bullet would only be stronger with a number the CV lacks, leave the number out.`;

/** The CV as text with ids on the editable parts ("0.2" = experience 0, bullet 2). */
export function tailorInput(data: ResumeData): string {
  const lines = [
    `Headline: ${data.basics.headline ?? "(none)"}`,
    `Summary: ${data.basics.summary ?? "(none)"}`,
    "Experience:",
    ...data.experience.flatMap((job, e) => [
      `${job.title} at ${job.company} (${job.start ?? "?"} - ${job.current ? "present" : (job.end ?? "?")})`,
      ...job.bullets.map((bullet, b) => `  [${e}.${b}] ${bullet}`),
    ]),
    `Skills: ${data.skills.map((group) => `${group.group ? `${group.group}: ` : ""}${group.items.join(", ")}`).join("; ")}`,
    ...data.projects.map((project) => `Project ${project.name}: ${project.description ?? ""} (${project.technologies.join(", ")})`),
    ...data.education.map((school) => `Education: ${[school.degree, school.field, school.institution].filter(Boolean).join(", ")}`),
    ...data.certifications.map((cert) => `Certification: ${cert.name}`),
    ...(data.languages.length ? [`Languages: ${data.languages.map((l) => [l.name, l.level].filter(Boolean).join(" ")).join(", ")}`] : []),
  ];
  return lines.join("\n");
}

export async function proposeTailoring(
  data: ResumeData,
  job: MatchJob,
  cvLanguage: Locale,
  uiLocale: Locale,
  progress?: AiProgress,
): Promise<TailorOutput> {
  const posting = [
    `${job.title} at ${job.company_name} (level: ${job.seniority})`,
    job.summary ?? "",
    `Technologies: ${job.technologies.join(", ")}`,
    `Requirements:\n- ${job.requirements.join("\n- ")}`,
    job.nice_to_have.length ? `Nice to have:\n- ${job.nice_to_have.join("\n- ")}` : "",
    job.responsibilities.length ? `Responsibilities:\n- ${job.responsibilities.join("\n- ")}` : "",
  ]
    .filter(Boolean)
    .join("\n");

  const cv = tailorInput(data);
  return generate(
    {
      schema: TailorOutput,
      name: "cv_tailoring",
      model: MODELS.smart,
      instructions: TAILOR_PROMPT,
      input: [
        `Write headline, summary and bullets in ${LANGUAGE_NAMES[cvLanguage]} (the CV's language), and every reason in ${LANGUAGE_NAMES[uiLocale]}.`,
        `Job posting:\n"""\n${posting}\n"""`,
        `CV:\n"""\n${cv}\n"""`,
      ].join("\n\n"),
      // Rewritten summary and bullets with a reason each: roughly the CV's own length
      expectedChars: Math.round(cv.length * 0.9) + 800,
    },
    progress,
  );
}
