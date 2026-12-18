import "server-only";
import type { CurrentUser } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";

/** AI actions that count toward the monthly limits (usage_events.kind). */
export type UsageKind = "review" | "tailor" | "cover_letter" | "chat" | "ats_check" | "learning_plan";

// Monthly limits; final numbers are set before launch (plan: step 8).
export const MONTHLY_LIMITS: Record<"free" | "pro", Partial<Record<UsageKind, number>>> = {
  free: { review: 3, tailor: 3, cover_letter: 2, ats_check: 5, learning_plan: 1 },
  pro: { review: 30, tailor: 60, cover_letter: 60, ats_check: 100, learning_plan: 10 },
};

export type Quota = { used: number; limit: number | null; allowed: boolean };

function monthStart(): string {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)).toISOString();
}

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
    .gte("created_at", monthStart());
  const used = count ?? 0;
  if (user.isAdmin) return { used, limit: null, allowed: true };
  const limit = MONTHLY_LIMITS[await plan(user.id)][kind] ?? null;
  return { used, limit, allowed: limit === null || used < limit };
}

export async function recordUsage(userId: string, kind: UsageKind): Promise<void> {
  const { error } = await createAdminClient().from("usage_events").insert({ user_id: userId, kind });
  if (error) console.error("Failed to record usage", error);
}
