import type { Locale } from "@/i18n/config";

/** A cover letter is plain text; paragraphs (greeting, body, sign-off) are separated by blank lines. */

export const TONES = ["formal", "friendly", "enthusiastic"] as const;
export type Tone = (typeof TONES)[number];
export const LENGTHS = ["short", "standard"] as const;
export type LetterLength = (typeof LENGTHS)[number];

export function splitParagraphs(content: string): string[] {
  return content
    .replace(/\r\n/g, "\n")
    .split(/\n\s*\n/)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean);
}

export function joinParagraphs(paragraphs: string[]): string {
  return paragraphs.map((paragraph) => paragraph.trim()).filter(Boolean).join("\n\n");
}

// Frequent function words; counting them is enough to tell Serbian from English postings (as in the crawler, normalize.py)
const SERBIAN_WORDS = new Set(
  "i u je za sa na se da od će kao ili su iz rad rada iskustvo poznavanje znanje godina posao tim nudimo tražimo radno mesto".split(" "),
);
const ENGLISH_WORDS = new Set("the and to of you we with for in our will are is be your an as on experience team work".split(" "));

/** The language of a posting. */
export function detectLanguage(text: string): Locale {
  const words = text.toLowerCase().match(/[a-zčćšžđ]+/g) ?? [];
  const count = (known: Set<string>) => words.filter((word) => known.has(word)).length;
  return count(SERBIAN_WORDS) > count(ENGLISH_WORDS) ? "sr" : "en";
}

export function letterFileName(name: string | null, company: string | null): string {
  const part = (value: string | null) =>
    (value ?? "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/đ/g, "dj")
      .replace(/Đ/g, "Dj")
      .replace(/[^A-Za-z0-9]+/g, "-")
      .replace(/^-|-$/g, "");
  return ["Pismo", part(name), part(company)].filter(Boolean).join("-") + ".docx";
}
