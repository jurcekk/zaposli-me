import "server-only";
import { cache } from "react";
import { io } from "next/cache";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export type CurrentUser = {
  id: string;
  email: string | null;
  name: string | null;
};

/**
 * The local user (the proxy signs every browser in, see lib/local-user.ts), or null when Supabase isn't
 * reachable. Reads cookies, so the calling component must be inside a <Suspense> boundary.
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
  const meta = (claims.user_metadata ?? {}) as Record<string, unknown>;
  return {
    id: claims.sub,
    email: typeof claims.email === "string" ? claims.email : null,
    name: (meta.full_name as string) ?? (meta.name as string) ?? null,
  };
});

/** The local user, or a 404 when there is none (Supabase not reachable). */
export async function requireUser(): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) notFound();
  return user;
}
