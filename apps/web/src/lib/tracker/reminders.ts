import "server-only";
import { getDictionary, t } from "@/i18n";
import { isLocale, type Locale } from "@/i18n/config";
import { siteUrl } from "@/lib/email/links";
import { renderReminderEmail } from "@/lib/email/reminder-template";
import { sendEmail } from "@/lib/email/send";
import { createAdminClient } from "@/lib/supabase/admin";
import { daysUntil } from "./board";

/**
 * Emails each user the tracker reminders that fall due today (or were missed), once per reminder date.
 * Run by the daily cron with the service client, so queries filter by user explicitly.
 */
export async function runReminders(now = new Date()) {
  const db = createAdminClient();
  const horizon = new Date(now.getTime() + 86_400_000).toISOString();
  const { data: rows, error } = await db
    .from("applications")
    .select("id, user_id, title, company_name, status, notes, remind_at")
    .not("remind_at", "is", null)
    .is("reminded_at", null)
    .lte("remind_at", horizon);
  if (error) throw new Error(`Failed to read reminders: ${error.message}`);
  const due = (rows ?? []).filter((row) => daysUntil(row.remind_at!, now) <= 0);

  const byUser = Map.groupBy(due, (row) => row.user_id);
  const stats = { users: byUser.size, sent: 0, failed: 0 };
  for (const [userId, items] of byUser) {
    try {
      const [{ data: profile }, { data: auth }] = await Promise.all([
        db.from("profiles").select("full_name, locale").eq("id", userId).maybeSingle(),
        db.auth.admin.getUserById(userId),
      ]);
      const email = auth?.user?.email;
      if (!email) continue;
      const locale: Locale = isLocale(profile?.locale) ? profile.locale : "sr";
      const dict = await getDictionary(locale);
      const name = profile?.full_name?.split(" ")[0];
      const base = siteUrl();
      const message = renderReminderEmail({
        items: items.map((item) => ({ title: item.title, company: item.company_name, status: dict.tracker.statuses[item.status], notes: item.notes })),
        labels: {
          subject: t(dict.reminders.subject, { count: items.length }),
          greeting: name ? t(dict.digest.greeting, { name }) : dict.digest.greetingNoName,
          intro: dict.reminders.intro,
          open: dict.reminders.open,
          why: dict.reminders.why,
          settings: dict.digest.settings,
        },
        trackerUrl: `${base}/${locale}/tracker`,
        settingsUrl: `${base}/${locale}/settings`,
      });
      if ((await sendEmail({ to: email, ...message })) !== "sent") continue;
      await db.from("applications").update({ reminded_at: now.toISOString() }).eq("user_id", userId).in("id", items.map((item) => item.id));
      stats.sent++;
    } catch (error) {
      console.error(`Reminders failed for user ${userId}`, error);
      stats.failed++;
    }
  }
  return stats;
}
