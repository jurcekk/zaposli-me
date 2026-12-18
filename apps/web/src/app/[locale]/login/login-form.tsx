"use client";

import { useState } from "react";
import { useSearchParams } from "next/navigation";
import { createClient } from "@/lib/supabase/browser";
import { safeRedirectPath, type OAuthProvider } from "@/lib/auth-providers";
import type { Locale } from "@/i18n/config";

type Props = {
  locale: Locale;
  providers: OAuthProvider[];
  providerLabels: Record<OAuthProvider, string>;
  localSignIn: boolean;
  labels: { enter: string; name: string; namePlaceholder: string; or: string; error: string; unavailable: string };
};

export function LoginForm({ locale, providers, providerLabels, localSignIn, labels }: Props) {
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
    <div className="space-y-4">
      {localSignIn && (
        <form
          action="/auth/local"
          method="post"
          className="space-y-3"
          onSubmit={(e) => {
            (e.currentTarget.elements.namedItem("next") as HTMLInputElement).value = nextPath();
            setStatus("redirecting");
          }}
        >
          <input type="hidden" name="next" />
          <label className="block space-y-1 text-sm">
            <span className="text-slate-600">{labels.name}</span>
            <input name="name" maxLength={80} autoComplete="given-name" placeholder={labels.namePlaceholder} className="w-full rounded-md border border-slate-300 px-3 py-2" />
          </label>
          <button
            type="submit"
            disabled={status === "redirecting"}
            className="w-full rounded-md bg-indigo-600 px-4 py-2 font-medium text-white hover:bg-indigo-500 disabled:opacity-60"
          >
            {labels.enter}
          </button>
        </form>
      )}
      {localSignIn && providers.length > 0 && <p className="text-center text-xs text-slate-400">{labels.or}</p>}
      {providers.map((provider) => (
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
      {!localSignIn && providers.length === 0 && <p className="rounded-md bg-amber-50 p-3 text-sm text-amber-800">{labels.unavailable}</p>}
      {status === "error" && <p className="text-sm text-red-600">{labels.error}</p>}
    </div>
  );
}

/** Shown when /auth/callback redirects back with ?error=1 (cancelled or failed OAuth). */
export function CallbackError({ message }: { message: string }) {
  const searchParams = useSearchParams();
  if (searchParams.get("error") !== "1") return null;
  return <p className="rounded-md bg-red-50 p-3 text-sm text-red-700">{message}</p>;
}
