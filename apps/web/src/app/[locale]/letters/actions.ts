"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { joinParagraphs } from "@/lib/letters/text";
import { createClient } from "@/lib/supabase/server";

export type LetterError = "auth" | "failed";

function failure(error: unknown): { error: LetterError } {
  console.error("Saving the cover letter failed", error);
  return { error: "failed" };
}

const Paragraphs = z.array(z.string().max(4000)).max(20);

export async function saveLetter(input: { letterId: string; paragraphs: string[] }): Promise<{ error: LetterError } | { ok: true }> {
  const user = await getCurrentUser();
  if (!user) return { error: "auth" };
  const parsed = z.object({ letterId: z.uuid(), paragraphs: Paragraphs }).parse(input);
  const { error } = await (await createClient())
    .from("cover_letters")
    .update({ content: joinParagraphs(parsed.paragraphs), updated_at: new Date().toISOString() })
    .eq("id", parsed.letterId); // RLS: only the owner's letter
  if (error) return failure(error);
  refresh();
  return { ok: true };
}

