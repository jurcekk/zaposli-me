import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";

/** Personal data rights (ZZPL): a full export and account deletion. Server-only, scoped to one user id. */

const RESUME_BUCKET = "resumes";
const USER_TABLES = [
  "email_prefs", "resumes", "resume_versions", "resume_reviews", "matches", "cover_letters", "applications",
  "ats_checks", "learning_plans", "chat_threads", "chat_messages", "usage_events", "subscriptions",
] as const;

/** Everything stored about the person, as JSON (vector embeddings left out: they're derived numbers). */
export async function exportUserData(userId: string, email: string | null) {
  const db = createAdminClient();
  const { data: profile } = await db.from("profiles").select("*").eq("id", userId).maybeSingle();
  const tables = await Promise.all(
    USER_TABLES.map(async (table) => {
      const { data, error } = await db.from(table).select("*").eq("user_id", userId);
      if (error) throw new Error(`Export of ${table} failed: ${error.message}`);
      return [table, (data ?? []).map((row) => Object.fromEntries(Object.entries(row).filter(([key]) => key !== "embedding")))] as const;
    }),
  );
  const { data: files } = await db.storage.from(RESUME_BUCKET).list(userId, { limit: 1000 });
  return {
    exported_at: new Date().toISOString(),
    account: { id: userId, email },
    profile,
    ...Object.fromEntries(tables),
    cv_files: (files ?? []).map((file) => ({ name: file.name, uploaded_at: file.created_at, size: file.metadata?.size ?? null })),
  };
}

/** Deletes the CV files, then the auth user; every table row goes with it (on delete cascade). */
export async function deleteUserAccount(userId: string) {
  const db = createAdminClient();
  for (;;) {
    const { data: files, error } = await db.storage.from(RESUME_BUCKET).list(userId, { limit: 100 });
    if (error) throw new Error(`Listing CV files failed: ${error.message}`);
    if (!files?.length) break;
    const { error: removeError } = await db.storage.from(RESUME_BUCKET).remove(files.map((file) => `${userId}/${file.name}`));
    if (removeError) throw new Error(`Deleting CV files failed: ${removeError.message}`);
  }
  const { error } = await db.auth.admin.deleteUser(userId);
  if (error) throw new Error(`Deleting the user failed: ${error.message}`);
}
