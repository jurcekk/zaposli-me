import "server-only";
import { getDictionary, t } from "@/i18n";
import { isLocale, type Locale } from "@/i18n/config";
import { renderDigestEmail, type DigestItem } from "@/lib/email/digest-template";
import { oneClickUnsubscribeUrl, siteUrl, unsubscribePageUrl } from "@/lib/email/links";
import { sendEmail } from "@/lib/email/send";
import { createAdminClient } from "@/lib/supabase/admin";
import { getQuota, recordUsage } from "@/lib/usage";
import { digestSince, isDigestDue, matchLevel, MIN_DIGEST_SCORE, type DigestFrequency } from "./rules";
import { fitsPreferences } from "./rules";
import { candidateJobs, primaryResume, readMatch, scoreCandidates, userPreferences } from "./service";

/**
 * The email digest, run once a day by the cron route. For each user whose digest is due: score the jobs
 * that appeared since the last digest against their primary CV, and email the best ones (at most 10).
 * Runs with the service client (no user session), so every query filters by the user explicitly.
 */

const MAX_ITEMS = 10;
const MAX_NEW_SCORES = 10;

export type DigestOutcome = "sent" | "no_matches" | "no_cv" | "no_email" | "not_sent" | "failed";
export type DigestStats = { checked: number; due: number } & Partial<Record<DigestOutcome, number>>;

type Prefs = { user_id: string; digest: DigestFrequency; last_sent_at: string | null };

async function digestForUser(prefs: Prefs, now: Date): Promise<DigestOutcome> {
  const db = createAdminClient();
  const userId = prefs.user_id;
  const [{ data: profile }, { data: auth }] = await Promise.all([
    db.from("profiles").select("full_name, locale, is_admin").eq("id", userId).maybeSingle(),
    db.auth.admin.getUserById(userId),
  ]);
  const email = auth?.user?.email;
  if (!email) return "no_email";
  const locale: Locale = isLocale(profile?.locale) ? profile.locale : "sr";

  const resume = await primaryResume(db, userId);
  if (!resume) return "no_cv";
  const since = digestSince(prefs.digest, prefs.last_sent_at, now);

  // Score new jobs first, within the user's monthly quota
  const quota = await getQuota({ id: userId, email, name: null, isAdmin: profile?.is_admin ?? false }, "match");
  const budget = Math.min(MAX_NEW_SCORES, quota.remaining);
  if (budget > 0) {
    const candidates = await candidateJobs(db, resume, { limit: budget, since });
    const scored = await scoreCandidates(db, resume, candidates, locale);
    await recordUsage(userId, "match", scored);
  }

  const settings = await userPreferences(db, userId);
  const { data: found } = await db
    .from("matches")
    .select("id, job_id, score, explanation, created_at, jobs!inner(slug, title, company_name, cities, work_mode, remote_abroad, is_active, first_seen_at)")
    .eq("user_id", userId)
    .eq("resume_id", resume.id)
    .is("notified_at", null)
    .gte("score", MIN_DIGEST_SCORE)
    .eq("jobs.is_active", true)
    .gte("jobs.first_seen_at", since)
    .order("score", { ascending: false })
    .limit(MAX_ITEMS * 3);
  const rows = (found ?? []).filter((row) => fitsPreferences(row.jobs, settings)).slice(0, MAX_ITEMS);

  const markRun = () => db.from("email_prefs").update({ last_sent_at: now.toISOString() }).eq("user_id", userId);
  if (!rows.length) {
    // Nothing new: the next digest starts from now, so these jobs aren't considered again
    await markRun();
    return "no_matches";
  }

  const dict = await getDictionary(locale);
  const base = siteUrl();
  const items: DigestItem[] = rows.map((row) => {
    const match = readMatch(row);
    const job = row.jobs;
    return {
      title: job.title,
      company: job.company_name,
      place: [job.cities.join(", "), job.work_mode ? dict.workMode[job.work_mode] : null].filter(Boolean).join(" · "),
      score: match.score,
      level: dict.matches.levels[matchLevel(match.score)],
      verdict: match.explanation.verdict,
      url: `${base}/${locale}/jobs/${job.slug}`,
    };
  });
  const { data: cv } = await db.from("resumes").select("title").eq("id", resume.id).single();
  const name = profile?.full_name?.split(" ")[0];
  const text = dict.digest;
  const message = renderDigestEmail({
    items,
    labels: {
      subject: t(text.subject, { count: items.length }),
      greeting: name ? t(text.greeting, { name }) : text.greetingNoName,
      intro: t(text.intro, { cv: cv?.title || dict.cv.defaultTitle }),
      view: text.view,
      allMatches: text.allMatches,
      why: text.why,
      settings: text.settings,
      unsubscribe: text.unsubscribe,
    },
    matchesUrl: `${base}/${locale}/matches`,
    settingsUrl: `${base}/${locale}/settings`,
    unsubscribeUrl: unsubscribePageUrl(userId, locale),
  });

  const result = await sendEmail({
    to: email,
    ...message,
    headers: {
      "List-Unsubscribe": `<${oneClickUnsubscribeUrl(userId)}>`,
      "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
    },
  });
  if (result !== "sent") return "not_sent";

  await db.from("matches").update({ notified_at: now.toISOString() }).in("id", rows.map((row) => row.id));
  await markRun();
  return "sent";
}

/**
 * Sends the digests that are due. `userId` limits the run to one user; `force` ignores the schedule
 * (both for testing from the cron route).
 */
export async function runDigest({ now = new Date(), userId, force = false }: { now?: Date; userId?: string; force?: boolean } = {}) {
  const db = createAdminClient();
  let query = db.from("email_prefs").select("user_id, digest, last_sent_at").neq("digest", "off");
  if (userId) query = query.eq("user_id", userId);
  const { data: prefs, error } = await query;
  if (error) throw new Error(`Failed to read email preferences: ${error.message}`);

  const due = (prefs ?? []).filter((row) => force || isDigestDue(row.digest, row.last_sent_at, now));
  const stats: DigestStats = { checked: prefs?.length ?? 0, due: due.length };
  // One user at a time: a few AI calls each, and a failure only skips that user
  for (const row of due) {
    let outcome: DigestOutcome;
    try {
      outcome = await digestForUser(row, now);
    } catch (error) {
      console.error(`Digest failed for user ${row.user_id}`, error);
      outcome = "failed";
    }
    stats[outcome] = (stats[outcome] ?? 0) + 1;
  }
  return stats;
}
