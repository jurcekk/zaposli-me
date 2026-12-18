/**
 * Sign-in is OAuth only: there is no registration form, and the email provider is disabled
 * in Supabase (supabase/config.jsonc), so an account is created on the first OAuth sign-in.
 */
export const OAUTH_PROVIDERS = ["google"] as const;
export type OAuthProvider = (typeof OAUTH_PROVIDERS)[number];

export const PROVIDER_NAMES: Record<OAuthProvider, string> = {
  google: "Google",
};

/** Relative in-app path to return to after sign-in; anything else falls back. */
export function safeRedirectPath(value: string | null | undefined, fallback: string): string {
  return value && value.startsWith("/") && !value.startsWith("//") && !value.startsWith("/\\") ? value : fallback;
}

/**
 * Developer sign-in without OAuth credentials: only under `next dev` and only against a
 * local Supabase, so it can never be reached in a production build.
 */
export function devLoginEnabled(): boolean {
  if (process.env.NODE_ENV !== "development") return false;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!url) return false;
  const host = new URL(url).hostname;
  return host === "127.0.0.1" || host === "localhost";
}
