import { timingSafeEqual } from "node:crypto";
import { runDigest } from "@/lib/matching/digest";
import { runReminders } from "@/lib/tracker/reminders";

// Daily emails: the jobs digest (scores new jobs for users whose digest is due) and tracker reminders
export const maxDuration = 300;

function authorized(request: Request): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  // Vercel Cron sends "Authorization: Bearer <CRON_SECRET>"
  const expected = Buffer.from(`Bearer ${secret}`);
  const given = Buffer.from(request.headers.get("authorization") ?? "");
  return expected.length === given.length && timingSafeEqual(expected, given);
}

/**
 * GET /api/cron/digest: digests and reminders. For testing, ?user=<id>[&force=1] runs only that user's
 * digest (force ignores the daily/weekly schedule).
 */
export async function GET(request: Request) {
  if (!authorized(request)) return new Response("Unauthorized", { status: 401 });
  const params = new URL(request.url).searchParams;
  const userId = params.get("user") ?? undefined;
  const digest = await runDigest({ userId, force: params.get("force") === "1" });
  const reminders = userId ? null : await runReminders();
  console.info("Daily emails", { digest, reminders });
  return Response.json({ digest, reminders });
}
