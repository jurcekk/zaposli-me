import "server-only";
import { cache } from "react";
import { io } from "next/cache";
import { createClient } from "@/lib/supabase/server";

export type CurrentUser = {
  id: string;
  email: string | null;
  name: string | null;
  isAdmin: boolean;
};

/**
 * The signed-in user, or null. Reads cookies, so the calling component must be
 * inside a <Suspense> boundary. Always verify the user in Server Actions too.
 * Cached per request, so the header and the page share one lookup.
 */
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  // The Supabase client reads the clock (session init, token expiry in getClaims). Cookies are
  // available while prefetching, so io() is what keeps those reads out of prerendering.
  await io();
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;
  if (!claims?.sub) return null;
  const { data: profile } = await supabase.from("profiles").select("is_admin").eq("id", claims.sub).maybeSingle();
  const meta = (claims.user_metadata ?? {}) as Record<string, unknown>;
  return {
    id: claims.sub,
    email: typeof claims.email === "string" ? claims.email : null,
    name: (meta.full_name as string) ?? (meta.name as string) ?? null,
    isAdmin: profile?.is_admin ?? false,
  };
});
