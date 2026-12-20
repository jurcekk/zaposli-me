import "server-only";
import { getDb } from "@/lib/db";
import type { ProfileRow, ResumeRow } from "@/lib/db/types";
import { CATEGORIES, SENIORITIES, type JobCategory, type Seniority } from "@/lib/jobs";
import { ResumeData } from "@/lib/resume/schema";

/**
 * The position the person is looking for. It decides which postings the crawler sends to the AI and
 * steers job matching. Set in Settings; when it isn't, it comes from the primary CV (its headline, field
 * and level). The crawler applies the same rule (crawler/src/crawler/target.py, load_target).
 */
export type Target = {
  role: string | null;
  categories: JobCategory[];
  seniority: Seniority | null;
  source: "settings" | "cv";
};

const isCategory = (value: string | null | undefined): value is JobCategory =>
  !!value && value !== "other_tech" && (CATEGORIES as readonly string[]).includes(value);
const isSeniority = (value: string | null | undefined): value is Seniority =>
  !!value && (SENIORITIES as readonly string[]).includes(value);

export async function loadTarget(): Promise<Target | null> {
  const db = await getDb();
  const profile = db.get<Pick<ProfileRow, "target_role" | "target_categories" | "target_seniority">>(
    "select target_role, target_categories, target_seniority from profile where id = 1",
  );
  const resume = db.get<Pick<ResumeRow, "data" | "role_category" | "seniority">>(
    "select data, role_category, seniority from resumes order by is_primary desc, created_at desc limit 1",
  );
  const cvSeniority = isSeniority(resume?.seniority) ? resume.seniority : null;
  const seniority = isSeniority(profile?.target_seniority) ? profile.target_seniority : cvSeniority;

  const role = profile?.target_role?.trim() || null;
  const categories = (profile?.target_categories ?? []).filter(isCategory);
  if (role || categories.length) return { role, categories, seniority, source: "settings" };

  if (!resume) return null;
  const parsed = ResumeData.safeParse(resume.data);
  const cvRole = parsed.success ? parsed.data.basics.headline?.trim() || parsed.data.experience[0]?.title?.trim() || null : null;
  const cvCategories = isCategory(resume.role_category) ? [resume.role_category] : [];
  if (!cvRole && !cvCategories.length) return null;
  return { role: cvRole, categories: cvCategories, seniority, source: "cv" };
}

/** The line added to the CV's matching text when the person set a position different from their CV. */
export function targetLine(target: Target | null): string | null {
  if (target?.source !== "settings") return null;
  return `Looking for: ${[target.role, target.categories.join(", ")].filter(Boolean).join("; ")}`;
}

/** Same shape as the crawler's embedding_text() for jobs, for matching without a CV. */
export function targetEmbeddingText(target: Target): string {
  return [
    target.role ?? "",
    `Category: ${target.categories.join(", ") || "unknown"}; seniority: ${target.seniority ?? "unknown"}`,
  ]
    .filter((line) => line.trim())
    .join("\n");
}
