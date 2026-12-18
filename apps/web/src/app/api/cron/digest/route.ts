import { timingSafeEqual } from "node:crypto";
import { runDigest } from "@/lib/matching/digest";

// Scores new jobs for every user whose digest is due, then emails them
export const maxDuration = 300;

function authorized(request: Request): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  // Vercel Cron sends "Authorization: Bearer <CRON_SECRET>"
  const expected = Buffer.from(`Bearer ${secret}`);
  const given = Buffer.from(request.headers.get("authorization") ?? "");
  return expected.length === given.length && timingSafeEqual(expected, given);
}

/** GET /api/cron/digest[?user=<id>&force=1] (force ignores the daily/weekly schedule, for testing). */
export async function GET(request: Request) {
  if (!authorized(request)) return new Response("Unauthorized", { status: 401 });
  const params = new URL(request.url).searchParams;
  const stats = await runDigest({ userId: params.get("user") ?? undefined, force: params.get("force") === "1" });
  console.info("Digest run", stats);
  return Response.json(stats);
}
