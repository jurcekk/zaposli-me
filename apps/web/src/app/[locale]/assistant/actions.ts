"use server";

import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export async function deleteThread(input: { threadId: string }): Promise<{ ok: boolean }> {
  const user = await getCurrentUser();
  if (!user) return { ok: false };
  const { threadId } = z.object({ threadId: z.uuid() }).parse(input);
  const { error } = await (await createClient()).from("chat_threads").delete().eq("id", threadId); // RLS; messages cascade
  return { ok: !error };
}
