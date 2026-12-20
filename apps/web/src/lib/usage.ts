import "server-only";
import { getDb } from "@/lib/db";

/**
 * Log of AI actions (usage_events.kind), so people can see how much they use their own OpenAI key.
 * There are no limits: everyone runs the app with their own key.
 */
// match: one event per job scored against a CV (matches page or job page)
// letter_rewrite: one rewritten cover letter paragraph
export type UsageKind = "review" | "match" | "tailor" | "cover_letter" | "letter_rewrite" | "ats_check";

export async function recordUsage(kind: UsageKind, count = 1): Promise<void> {
  if (count < 1) return;
  const db = await getDb();
  db.transaction(() => {
    for (let i = 0; i < count; i++) db.run("insert into usage_events (kind) values (?)", kind);
  });
}

/** AI actions this calendar month, by kind. */
export async function monthlyUsage(): Promise<Partial<Record<UsageKind, number>>> {
  const db = await getDb(); // first: it marks the read as request-time, so the date below is today's
  const now = new Date();
  const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)).toISOString();
  const rows = db.all<{ kind: UsageKind; count: number }>(
    "select kind, count(*) as count from usage_events where created_at >= ? group by kind",
    monthStart,
  );
  return Object.fromEntries(rows.map((row) => [row.kind, row.count]));
}
