/** Application tracker: statuses in board order and small pure helpers. */

export const STATUSES = ["saved", "applied", "interview", "offer", "rejected"] as const;
export type ApplicationStatus = (typeof STATUSES)[number];

/** Moving past "saved" means the application was sent: date it then, unless already dated. */
export function appliedAtFor(status: ApplicationStatus, current: string | null, now: Date): string | null {
  if (current || status === "saved") return current;
  return now.toISOString();
}

/** Whole days from today to the reminder (negative: overdue), by the Belgrade calendar. */
export function daysUntil(date: string, now: Date): number {
  const day = (value: Date) => {
    const [y, m, d] = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Belgrade", year: "numeric", month: "2-digit", day: "2-digit" })
      .format(value)
      .split("-")
      .map(Number);
    return Date.UTC(y, m - 1, d) / 86_400_000;
  };
  return day(new Date(date)) - day(now);
}
