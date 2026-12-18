"use client";

import { useState } from "react";
import { useSearchParams } from "next/navigation";
import { createClient } from "@/lib/supabase/browser";
import { OAUTH_PROVIDERS, safeRedirectPath, type OAuthProvider } from "@/lib/auth-providers";
import type { Locale } from "@/i18n/config";

type Props = {
  locale: Locale;
  providerLabels: Record<OAuthProvider, string>;
  errorLabel: string;
  devLogin: boolean;
};

export function LoginForm({ locale, providerLabels, errorLabel, devLogin }: Props) {
  const [status, setStatus] = useState<"idle" | "redirecting" | "error">("idle");

  const nextPath = () => safeRedirectPath(new URLSearchParams(window.location.search).get("next"), `/${locale}`);

  async function signIn(provider: OAuthProvider) {
    setStatus("redirecting");
    const { error } = await createClient().auth.signInWithOAuth({
      provider,
      options: { redirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(nextPath())}` },
    });
    if (error) setStatus("error");
  }

  return (
    <div className="space-y-3">
      {OAUTH_PROVIDERS.map((provider) => (
        <button
          key={provider}
          type="button"
          onClick={() => signIn(provider)}
          disabled={status === "redirecting"}
          className="w-full rounded-md border border-slate-300 bg-white px-4 py-2 font-medium text-slate-800 hover:border-slate-400 disabled:opacity-60"
        >
          {providerLabels[provider]}
        </button>
      ))}
      {devLogin && (
        <form
          action="/auth/dev-login"
          method="post"
          onSubmit={(e) => {
            (e.currentTarget.elements.namedItem("next") as HTMLInputElement).value = nextPath();
          }}
        >
          <input type="hidden" name="next" />
          <button type="submit" className="w-full rounded-md border border-dashed border-amber-400 bg-amber-50 px-4 py-2 text-sm text-amber-900">
            Dev sign-in (local only)
          </button>
        </form>
      )}
      {status === "error" && <p className="text-sm text-red-600">{errorLabel}</p>}
    </div>
  );
}

/** Shown when /auth/callback redirects back with ?error=1 (cancelled or failed OAuth). */
export function CallbackError({ message }: { message: string }) {
  const searchParams = useSearchParams();
  if (searchParams.get("error") !== "1") return null;
  return <p className="rounded-md bg-red-50 p-3 text-sm text-red-700">{message}</p>;
}
