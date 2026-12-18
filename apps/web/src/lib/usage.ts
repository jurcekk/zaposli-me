import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Log of AI actions (usage_events.kind), so people can see how much they use their own OpenAI key.
 * There are no limits: everyone runs the app with their own key.
 */
// match: one event per job scored against a CV (page, job page or email digest)
// letter_rewrite: one rewritten cover letter paragraph
export type UsageKind =
  | "review" | "match" | "tailor" | "cover_letter" | "letter_rewrite" | "chat" | "ats_check" | "learning_plan";

export async function recordUsage(userId: string, kind: UsageKind, count = 1): Promise<void> {
  if (count < 1) return;
  const rows = Array.from({ length: count }, () => ({ user_id: userId, kind }));
  const { error } = await createAdminClient().from("usage_events").insert(rows);
  if (error) console.error("Failed to record usage", error);
}

/** AI actions this calendar month, by kind. */
export async function monthlyUsage(userId: string): Promise<Partial<Record<UsageKind, number>>> {
  const now = new Date();
  const { data } = await createAdminClient()
    .from("usage_events")
    .select("kind")
    .eq("user_id", userId)
    .gte("created_at", new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)).toISOString())
    .limit(100_000);
  const counts: Partial<Record<UsageKind, number>> = {};
  for (const row of data ?? []) counts[row.kind as UsageKind] = (counts[row.kind as UsageKind] ?? 0) + 1;
  return counts;
}
