import "server-only";
import type { CurrentUser } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";

/** AI actions that count toward the monthly limits (usage_events.kind). */
// match: one event per job scored against a CV (page, job page or email digest)
// letter_rewrite: one rewritten cover letter paragraph
export type UsageKind =
  | "review" | "match" | "tailor" | "cover_letter" | "letter_rewrite" | "chat" | "ats_check" | "learning_plan";

// Monthly limits; final numbers are set before launch (plan: step 8).
export const MONTHLY_LIMITS: Record<"free" | "pro", Partial<Record<UsageKind, number>>> = {
  free: { review: 3, match: 100, tailor: 3, cover_letter: 2, letter_rewrite: 30, ats_check: 5, learning_plan: 1 },
  pro: { review: 30, match: 1000, tailor: 60, cover_letter: 60, letter_rewrite: 600, ats_check: 100, learning_plan: 10 },
};

// Daily limits: assistant messages (one event per message the person sends)
export const DAILY_LIMITS: Record<"free" | "pro", Partial<Record<UsageKind, number>>> = {
  free: { chat: 20 },
  pro: { chat: 200 },
};

export type Quota = { used: number; limit: number | null; allowed: boolean; remaining: number };

function monthStart(): string {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)).toISOString();
}

function dayStart(): string {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())).toISOString();
}

const isDaily = (kind: UsageKind) => kind in DAILY_LIMITS.free;

async function plan(userId: string): Promise<"free" | "pro"> {
  const { data } = await createAdminClient()
    .from("subscriptions")
    .select("plan, status")
    .eq("user_id", userId)
    .maybeSingle();
  return data?.plan === "pro" && ["active", "trialing", "past_due"].includes(data.status) ? "pro" : "free";
}

export async function getQuota(user: CurrentUser, kind: UsageKind): Promise<Quota> {
  const { count } = await createAdminClient()
    .from("usage_events")
    .select("id", { count: "exact", head: true })
    .eq("user_id", user.id)
    .eq("kind", kind)
    .gte("created_at", isDaily(kind) ? dayStart() : monthStart());
  const used = count ?? 0;
  if (user.isAdmin) return { used, limit: null, allowed: true, remaining: Infinity };
  const tier = await plan(user.id);
  const limit = (isDaily(kind) ? DAILY_LIMITS : MONTHLY_LIMITS)[tier][kind] ?? null;
  const remaining = limit === null ? Infinity : Math.max(0, limit - used);
  return { used, limit, allowed: remaining > 0, remaining };
}

export async function recordUsage(userId: string, kind: UsageKind, count = 1): Promise<void> {
  if (count < 1) return;
  const rows = Array.from({ length: count }, () => ({ user_id: userId, kind }));
  const { error } = await createAdminClient().from("usage_events").insert(rows);
  if (error) console.error("Failed to record usage", error);
}
