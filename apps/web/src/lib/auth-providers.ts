/**
 * Sign-in for a self-hosted install. By default it's one click ("local sign-in"): the app runs on the
 * person's own computer against a local Supabase, so there is nothing to protect with a password.
 * OAuth (Google) is optional, for installs shared with others; it needs its own client id and secret.
 */
export const OAUTH_PROVIDERS = ["google"] as const;
export type OAuthProvider = (typeof OAUTH_PROVIDERS)[number];

export const PROVIDER_NAMES: Record<OAuthProvider, string> = {
  google: "Google",
};

/** OAuth providers turned on for this install (AUTH_GOOGLE_ENABLED=true plus the Supabase settings). */
export function enabledOAuthProviders(): OAuthProvider[] {
  return OAUTH_PROVIDERS.filter((provider) => process.env[`AUTH_${provider.toUpperCase()}_ENABLED`] === "true");
}

/** Relative in-app path to return to after sign-in; anything else falls back. */
export function safeRedirectPath(value: string | null | undefined, fallback: string): string {
  return value && value.startsWith("/") && !value.startsWith("//") && !value.startsWith("/\\") ? value : fallback;
}

/**
 * One-click local sign-in: only against a Supabase running on this machine, and LOCAL_SIGN_IN=false turns
 * it off. The app itself listens on 127.0.0.1 only (package.json scripts), so the network can't reach it.
 */
export function localSignInEnabled(): boolean {
  if (process.env.LOCAL_SIGN_IN === "false") return false;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!url) return false;
  const host = new URL(url).hostname;
  return host === "127.0.0.1" || host === "localhost";
}
