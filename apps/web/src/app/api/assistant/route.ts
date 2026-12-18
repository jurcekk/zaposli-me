import { z } from "zod";
import { isLocale, type Locale } from "@/i18n/config";
import { isServiceError } from "@/lib/ai/client";
import { runAssistant, type AssistantEvent, type HistoryMessage, type StoredChatContent } from "@/lib/assistant/run";
import type { ToolName } from "@/lib/assistant/tools";
import { getCurrentUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { getQuota, recordUsage } from "@/lib/usage";

// A turn may chain several tools, including tailoring a CV (~30 s)
export const maxDuration = 300;

const HISTORY_MESSAGES = 30;
const Body = z.object({
  threadId: z.uuid().nullable(),
  message: z.string().trim().min(1).max(4000),
  locale: z.string().refine(isLocale).transform((value) => value as Locale),
});

/** POST /api/assistant: one message to the career assistant; the reply streams back as NDJSON events. */
export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return Response.json({ error: "auth" }, { status: 401 });
  const parsed = Body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "failed" }, { status: 400 });
  const { message, locale } = parsed.data;
  if (!(await getQuota(user, "chat")).allowed) return Response.json({ error: "quota" }, { status: 429 });

  const db = await createClient();
  let threadId = parsed.data.threadId;
  let history: HistoryMessage[] = [];
  if (threadId) {
    const { data: thread } = await db.from("chat_threads").select("id").eq("id", threadId).maybeSingle(); // RLS: own threads
    if (!thread) return Response.json({ error: "failed" }, { status: 404 });
    const { data: rows } = await db
      .from("chat_messages")
      .select("role, content")
      .eq("thread_id", threadId)
      .order("created_at", { ascending: false })
      .limit(HISTORY_MESSAGES);
    history = (rows ?? [])
      .reverse()
      .filter((row) => row.role === "user" || row.role === "assistant")
      .map((row) => ({ role: row.role as HistoryMessage["role"], text: (row.content as StoredChatContent).text ?? "" }))
      .filter((row) => row.text);
  } else {
    const { data: thread, error } = await db
      .from("chat_threads")
      .insert({ user_id: user.id, title: message.replace(/\s+/g, " ").slice(0, 80) })
      .select("id")
      .single();
    if (error) return Response.json({ error: "failed" }, { status: 500 });
    threadId = thread.id;
  }
  await db.from("chat_messages").insert({ thread_id: threadId, user_id: user.id, role: "user", content: { text: message } });
  await recordUsage(user.id, "chat"); // counted when sent, so stopping a reply doesn't refund it

  const abort = new AbortController();
  request.signal.addEventListener("abort", () => abort.abort());
  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      // What was streamed so far, kept if the turn fails or the person stops it
      const partial = { text: "", tools: [] as ToolName[] };
      const emit = (event: AssistantEvent) => {
        if (event.type === "text") partial.text += event.delta;
        if (event.type === "tool") partial.tools.push(event.name);
        if (!abort.signal.aborted) controller.enqueue(encoder.encode(JSON.stringify(event) + "\n"));
      };
      emit({ type: "thread", id: threadId });
      let reply = partial;
      try {
        reply = await runAssistant({ history, message, ctx: { db, user, locale }, emit, signal: abort.signal });
      } catch (error) {
        if (!abort.signal.aborted) {
          console.error("Assistant turn failed", error);
          emit({ type: "error", code: isServiceError(error) ? "service" : "failed" });
        }
      }
      if (reply.text.trim()) {
        const content: StoredChatContent = { text: reply.text, tools: [...new Set(reply.tools)] };
        await db.from("chat_messages").insert({ thread_id: threadId, user_id: user.id, role: "assistant", content });
      }
      await db.from("chat_threads").update({ updated_at: new Date().toISOString() }).eq("id", threadId);
      emit({ type: "done" });
      if (!abort.signal.aborted) controller.close();
    },
    cancel() {
      abort.abort();
    },
  });
  return new Response(stream, { headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store" } });
}
