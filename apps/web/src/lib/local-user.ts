import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";

/**
 * rezime runs on one person's computer, so there is no sign-in: the proxy signs the browser in as the
 * one local user, created on first use. Supabase Auth still runs underneath, so row-level security and
 * storage policies work as usual. Only against a Supabase on this machine; the app itself listens on
 * 127.0.0.1 (package.json scripts), so nobody else on the network can reach it.
 */
export const LOCAL_USER_EMAIL = "me@rezime.local";

export function isLocalSupabase(url = process.env.NEXT_PUBLIC_SUPABASE_URL): boolean {
  if (!url) return false;
  const host = new URL(url).hostname;
  return host === "127.0.0.1" || host === "localhost";
}

/** Starts a session for the local user on the given (cookie-backed) client. */
export async function signInLocalUser(supabase: SupabaseClient<Database>): Promise<void> {
  if (!isLocalSupabase()) throw new Error("rezime only runs against a local Supabase (NEXT_PUBLIC_SUPABASE_URL)");
  const admin = createClient<Database>(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const created = await admin.auth.admin.createUser({ email: LOCAL_USER_EMAIL, email_confirm: true });
  if (created.error && created.error.code !== "email_exists") throw created.error;
  // A magic link generated with the admin API and verified right away: no email is sent
  const link = await admin.auth.admin.generateLink({ type: "magiclink", email: LOCAL_USER_EMAIL });
  if (link.error) throw link.error;
  const { error } = await supabase.auth.verifyOtp({ type: "magiclink", token_hash: link.data.properties.hashed_token });
  if (error) throw error;
}
