import "server-only";
import mammoth from "mammoth";
import { extractImages, extractLinks, extractText, getDocumentProxy } from "unpdf";
import type { FileFacts } from "./checks";

export const MAX_FILE_BYTES = 10 * 1024 * 1024;
const MIN_TEXT_CHARS = 250; // less usually means a scanned (image-only) PDF
const MAX_TEXT_CHARS = 30_000;

export type ResumeFileErrorCode = "unsupported" | "unreadable" | "no_text" | "too_large";

export class ResumeFileError extends Error {
  constructor(readonly code: ResumeFileErrorCode) {
    super(`CV file: ${code}`);
  }
}

export type ExtractedResume = { text: string; facts: FileFacts };

/** Sniffs the real type from the content: the browser-reported MIME type is not trusted. */
export function detectKind(bytes: Uint8Array): "pdf" | "docx" | null {
  const head = String.fromCharCode(...bytes.subarray(0, 5));
  if (head === "%PDF-") return "pdf";
  if (head.startsWith("PK\u0003\u0004")) return "docx"; // a ZIP; mammoth rejects ZIPs that aren't Word files
  return null;
}

function normalize(text: string): string {
  return text
    .replace(/\r/g, "")
    .replace(/[ \t\u00a0]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

const LINKEDIN_EXPORT = /linkedin\.com\/in\//i;
const LINKEDIN_PAGE_FOOTER = /Page \d+ of \d+|Strana \d+ od \d+/;

async function readPdf(bytes: Uint8Array): Promise<ExtractedResume> {
  const pdf = await getDocumentProxy(new Uint8Array(bytes));
  try {
    const { totalPages, text } = await extractText(pdf, { mergePages: true });
    const { links } = await extractLinks(pdf);
    // A portrait-shaped picture of a reasonable size on the first page is almost always a photo
    const images = await extractImages(pdf, 1).catch(() => []);
    const hasPhoto = images.some((image) => {
      const ratio = image.width / image.height;
      return image.width >= 80 && image.height >= 80 && ratio > 0.55 && ratio < 1.3;
    });
    const clean = normalize(text);
    return {
      text: clean,
      facts: {
        kind: "pdf",
        pages: totalPages,
        words: clean.split(/\s+/).length,
        hasPhoto,
        links: [...new Set(links.flat())],
        isLinkedInExport: LINKEDIN_EXPORT.test(clean) && LINKEDIN_PAGE_FOOTER.test(clean),
      },
    };
  } finally {
    await pdf.loadingTask.destroy();
  }
}

async function readDocx(bytes: Uint8Array): Promise<ExtractedResume> {
  const buffer = Buffer.from(bytes);
  const [{ value: text }, { value: html }] = await Promise.all([
    mammoth.extractRawText({ buffer }),
    mammoth.convertToHtml({ buffer }),
  ]);
  const clean = normalize(text);
  return {
    text: clean,
    facts: {
      kind: "docx",
      pages: null,
      words: clean.split(/\s+/).length,
      // Embedded pictures live in word/media/; file names in a ZIP's directory are stored uncompressed
      hasPhoto: buffer.includes("word/media/"),
      links: [...new Set([...html.matchAll(/href="(https?:[^"]+)"/g)].map((match) => match[1]))],
      isLinkedInExport: false,
    },
  };
}

export async function extractResumeFile(bytes: Uint8Array): Promise<ExtractedResume> {
  if (bytes.byteLength > MAX_FILE_BYTES) throw new ResumeFileError("too_large");
  const kind = detectKind(bytes);
  if (!kind) throw new ResumeFileError("unsupported");
  let result: ExtractedResume;
  try {
    result = kind === "pdf" ? await readPdf(bytes) : await readDocx(bytes);
  } catch (error) {
    console.warn("CV file could not be read", error);
    throw new ResumeFileError("unreadable");
  }
  if (result.text.length < MIN_TEXT_CHARS) throw new ResumeFileError("no_text");
  return { ...result, text: result.text.slice(0, MAX_TEXT_CHARS) };
}
