import "server-only";
import type { Dictionary } from "@/i18n";
import type { Locale } from "@/i18n/config";
import { getDb } from "@/lib/db";
import { formatDateTime } from "@/lib/format";

/** A CV as an option to choose from. */
export type ResumeOption = { id: string; label: string; isPrimary: boolean };

/** The person's CVs for a select, the primary one first. */
export async function resumeOptions(locale: Locale, dict: Dictionary): Promise<ResumeOption[]> {
  const rows = (await getDb()).all<{ id: string; title: string | null; is_primary: boolean; created_at: string }>(
    "select id, title, is_primary, created_at from resumes order by is_primary desc, created_at desc",
  );
  return withDistinctLabels(
    rows.map((row) => ({
      id: row.id,
      label: row.title || dict.cv.defaultTitle,
      isPrimary: row.is_primary,
      added: formatDateTime(row.created_at, locale) ?? "",
    })),
  );
}

/** CVs with the same name (it defaults to the headline) get the time they were added, to tell them apart. */
export function withDistinctLabels(options: (ResumeOption & { added: string })[]): ResumeOption[] {
  return options.map(({ added, ...option }) => {
    const repeated = options.some((other) => other.id !== option.id && other.label === option.label);
    return repeated ? { ...option, label: `${option.label} (${added})` } : option;
  });
}
