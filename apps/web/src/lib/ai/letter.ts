import "server-only";
import { z } from "zod";
import type { Locale } from "@/i18n/config";
import { MODELS } from "@/lib/ai/client";
import { generate, type AiProgress } from "@/lib/ai/structured";
import type { MatchJob } from "@/lib/ai/match";
import type { LetterLength, Tone } from "@/lib/letters/text";

const LANGUAGE_NAMES: Record<Locale, string> = { sr: "Serbian (Latin script)", en: "English" };

/** The letter's language wins over the posting's and the CV's (the model drifts to theirs otherwise). */
function languageRule(language: Locale) {
  return `Write only in ${LANGUAGE_NAMES[language]}, even when the posting, the CV or other paragraphs are in another language.`;
}

const TONE_GUIDE: Record<Tone, string> = {
  formal: "formal and polite, as for a bank or a large company",
  friendly: "warm and direct, as for a startup or a small team",
  enthusiastic: "energetic and positive, showing real interest, without exaggerating",
};

const LENGTH_GUIDE: Record<LetterLength, string> = {
  short: "about 120-160 words in 2 body paragraphs",
  standard: "about 220-300 words in 3 body paragraphs",
};

const LetterOutput = z.object({
  greeting: z.string().describe('Salutation line, e.g. "Poštovani," or "Dear Hiring Team,"'),
  body: z.array(z.string()).describe("Body paragraphs"),
  closing: z.string().describe('Sign-off line without the name, e.g. "Srdačan pozdrav," or "Kind regards,"'),
});

const RULES = `Rules:
- Use only facts from the CV: never invent experience, technologies, numbers, employers or results.
  Facts about the company and the role come only from the posting.
- Connect the person's real experience to the job's main requirements, most relevant first.
- No clichés ("I am writing to apply…", "team player", "passionate"), no repeating the CV line by line.
- In Serbian, address the reader with "Vi" and never reveal or assume the person's gender: avoid gendered
  past-tense verbs and adjectives (radio/radila, zainteresovan/zainteresovana); prefer noun phrases and
  present tense ("Moje iskustvo obuhvata…", "Radim na…", "Želim da…").`;

function posting(job: MatchJob): string {
  return [
    `${job.title} at ${job.company_name} (level: ${job.seniority})`,
    job.summary ?? "",
    `Technologies: ${job.technologies.join(", ")}`,
    `Requirements:\n- ${job.requirements.join("\n- ")}`,
    job.responsibilities.length ? `Responsibilities:\n- ${job.responsibilities.join("\n- ")}` : "",
  ]
    .filter(Boolean)
    .join("\n");
}

export async function writeLetter(input: {
  job: MatchJob;
  cvText: string;
  name: string | null;
  language: Locale;
  tone: Tone;
  length: LetterLength;
}, progress?: AiProgress): Promise<string[]> {
  const letter = await generate(
    {
      schema: LetterOutput,
      name: "cover_letter",
      model: MODELS.smart,
      instructions: `You write cover letters for IT jobs in Serbia. ${languageRule(input.language)}\n${RULES}`,
      input: [
        `Write in ${LANGUAGE_NAMES[input.language]}. Tone: ${TONE_GUIDE[input.tone]}. Length: ${LENGTH_GUIDE[input.length]}.`,
        `Job posting:\n"""\n${posting(input.job)}\n"""`,
        `CV:\n"""\n${input.cvText.slice(0, 12_000)}\n"""`,
      ].join("\n\n"),
      expectedChars: input.length === "short" ? 1150 : 1850, // measured: standard 1.8k
    },
    progress,
  );
  const signOff = input.name ? `${letter.closing.trim()}\n${input.name}` : letter.closing.trim();
  return [letter.greeting.trim(), ...letter.body.map((paragraph) => paragraph.trim()), signOff].filter(Boolean);
}

const RewriteOutput = z.object({ paragraph: z.string() });

/** Rewrites one paragraph of the letter, keeping the rest as context. */
export async function rewriteParagraph(input: {
  paragraphs: string[];
  index: number;
  hint: string | null;
  cvText: string;
  job: MatchJob | null;
  language: Locale;
  tone: Tone;
}, progress?: AiProgress): Promise<string> {
  const letter = input.paragraphs.map((paragraph, i) => `[${i}] ${paragraph}`).join("\n\n");
  const result = await generate(
    {
      schema: RewriteOutput,
      name: "paragraph",
      model: MODELS.fast,
      instructions: `You improve one paragraph of a cover letter for an IT job in Serbia. ${languageRule(input.language)}\n${RULES}`,
      input: [
      `Rewrite paragraph [${input.index}] in ${LANGUAGE_NAMES[input.language]}, tone: ${TONE_GUIDE[input.tone]}.`,
      "Keep its role in the letter and about the same length; don't repeat other paragraphs.",
      input.hint ? `The person asks: """${input.hint.slice(0, 500)}"""` : "Make it clearer and more specific.",
      `Letter:\n"""\n${letter}\n"""`,
      input.job ? `Job posting:\n"""\n${posting(input.job)}\n"""` : "",
      `CV:\n"""\n${input.cvText.slice(0, 12_000)}\n"""`,
    ]
      .filter(Boolean)
      .join("\n\n"),
      expectedChars: input.paragraphs[input.index].length + 40,
    },
    progress,
  );
  const paragraph = result.paragraph.trim();
  if (!paragraph) throw new Error("The model returned no paragraph");
  return paragraph;
}
