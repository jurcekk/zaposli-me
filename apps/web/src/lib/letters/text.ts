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
