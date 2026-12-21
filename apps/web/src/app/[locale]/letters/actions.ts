"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { getDb } from "@/lib/db";
import { joinParagraphs } from "@/lib/letters/text";

export type LetterError = "failed";

const Paragraphs = z.array(z.string().max(4000)).max(20);

export async function saveLetter(input: { letterId: string; paragraphs: string[] }): Promise<{ error: LetterError } | { ok: true }> {
  const parsed = z.object({ letterId: z.uuid(), paragraphs: Paragraphs }).safeParse(input);
  if (!parsed.success) return { error: "failed" };
  const { letterId, paragraphs } = parsed.data;
  const db = await getDb();
  if (!db.update("cover_letters", { content: joinParagraphs(paragraphs) }, "id = ?", letterId)) return { error: "failed" };
  refresh();
  return { ok: true };
}

