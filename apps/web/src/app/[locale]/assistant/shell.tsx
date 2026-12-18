import Link from "next/link";
import { notFound } from "next/navigation";
import { t, type Dictionary } from "@/i18n";
import type { Locale } from "@/i18n/config";
import type { StoredChatContent } from "@/lib/assistant/run";
import { getCurrentUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { getQuota } from "@/lib/usage";
import { Chat, type ChatMessage } from "./chat";
import { DeleteThread } from "./delete-thread";

/** Conversation list and chat; threadId null starts a new conversation. */
export async function AssistantShell({ locale, dict, threadId }: { locale: Locale; dict: Dictionary; threadId: string | null }) {
  const user = await getCurrentUser();
  if (!user) notFound();
  const supabase = await createClient();
  const [{ data: threads }, messages, quota] = await Promise.all([
    supabase.from("chat_threads").select("id, title").order("updated_at", { ascending: false }).limit(30),
    threadId ? supabase.from("chat_messages").select("role, content").eq("thread_id", threadId).order("created_at").limit(200) : null,
    getQuota(user, "chat"),
  ]);
  if (threadId && !threads?.some((thread) => thread.id === threadId)) {
    const { data: own } = await supabase.from("chat_threads").select("id").eq("id", threadId).maybeSingle();
    if (!own) notFound();
  }
  const text = dict.assistant;
  const initial: ChatMessage[] = (messages?.data ?? [])
    .filter((row) => row.role === "user" || row.role === "assistant")
    .map((row) => {
      const content = row.content as StoredChatContent;
      return { role: row.role as ChatMessage["role"], text: content.text ?? "", tools: content.tools ?? [] };
    });

  return (
    <div className="grid gap-6 md:grid-cols-[14rem_1fr]">
      <aside className="space-y-2">
        <Link href={`/${locale}/assistant`} className="block rounded-md bg-indigo-600 px-3 py-2 text-center text-sm font-medium text-white hover:bg-indigo-500">
          + {text.newChat}
        </Link>
        {threads && threads.length > 0 && (
          <details open className="group md:open:block">
            <summary className="cursor-pointer px-1 py-1 text-xs font-semibold uppercase tracking-wide text-slate-500">{text.history}</summary>
            <ul className="mt-1 space-y-0.5">
              {threads.map((thread) => (
                <li key={thread.id}>
                  <Link
                    href={`/${locale}/assistant/${thread.id}`}
                    aria-current={thread.id === threadId ? "page" : undefined}
                    className={`block truncate rounded px-2 py-1.5 text-sm ${thread.id === threadId ? "bg-indigo-50 font-medium text-indigo-800" : "text-slate-700 hover:bg-slate-100"}`}
                  >
                    {thread.title || text.untitled}
                  </Link>
                </li>
              ))}
            </ul>
          </details>
        )}
        <p className="px-1 text-xs text-slate-500">{quota.limit === null ? null : t(text.quota, { remaining: quota.remaining, limit: quota.limit })}</p>
      </aside>
      <div className="min-w-0 space-y-2">
        <Chat key={threadId ?? "new"} locale={locale} threadId={threadId} initialMessages={initial} labels={text} />
        {threadId && (
          <div className="text-right">
            <DeleteThread threadId={threadId} locale={locale} label={text.delete} confirmText={text.deleteConfirm} />
          </div>
        )}
      </div>
    </div>
  );
}
