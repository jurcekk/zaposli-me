import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";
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

type Db = SupabaseClient<Database>;

const isCategory = (value: string | null | undefined): value is JobCategory =>
  !!value && value !== "other_tech" && (CATEGORIES as readonly string[]).includes(value);
const isSeniority = (value: string | null | undefined): value is Seniority =>
  !!value && (SENIORITIES as readonly string[]).includes(value);

export async function loadTarget(db: Db, userId: string): Promise<Target | null> {
  const [{ data: profile }, { data: resume }] = await Promise.all([
    db.from("profiles").select("target_role, target_categories, target_seniority").eq("id", userId).maybeSingle(),
    db
      .from("resumes")
      .select("data, role_category, seniority")
      .eq("user_id", userId)
      .order("is_primary", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);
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
