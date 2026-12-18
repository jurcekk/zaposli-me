"use client";

import { useState } from "react";
import { useSearchParams } from "next/navigation";
import { createClient } from "@/lib/supabase/browser";
import type { Dictionary } from "@/i18n";
import type { Locale } from "@/i18n/config";

export function LoginForm({ locale, labels }: { locale: Locale; labels: Dictionary["auth"] }) {
  const [email, setEmail] = useState("");
  const [status, setStatus] = useState<"idle" | "sending" | "sent" | "error">("idle");

  const redirectTo = () => {
    const next = new URLSearchParams(window.location.search).get("next") ?? `/${locale}`;
    const safeNext = next.startsWith("/") && !next.startsWith("//") ? next : `/${locale}`;
    return `${window.location.origin}/auth/callback?next=${encodeURIComponent(safeNext)}`;
  };

  async function signInWithGoogle() {
    const supabase = createClient();
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: redirectTo() },
    });
    if (error) setStatus("error");
  }

  async function sendMagicLink(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setStatus("sending");
    const supabase = createClient();
    const { error } = await supabase.auth.signInWithOtp({
      email,
      options: { emailRedirectTo: redirectTo() },
    });
    setStatus(error ? "error" : "sent");
  }

  if (status === "sent") {
    return (
      <p className="rounded-md bg-emerald-50 p-3 text-sm text-emerald-800">
        {labels.linkSent.replace("{email}", email)}
      </p>
    );
  }

  return (
    <div className="space-y-4">
      <button
        type="button"
        onClick={signInWithGoogle}
        className="w-full rounded-md border border-slate-300 bg-white px-4 py-2 font-medium text-slate-800 hover:border-slate-400"
      >
        {labels.google}
      </button>
      <div className="flex items-center gap-3 text-xs text-slate-400">
        <span className="h-px flex-1 bg-slate-200" />
        {labels.or}
        <span className="h-px flex-1 bg-slate-200" />
      </div>
      <form onSubmit={sendMagicLink} className="space-y-3">
        <label className="block space-y-1 text-sm">
          <span className="text-slate-600">{labels.email}</span>
          <input
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="w-full rounded-md border border-slate-300 px-3 py-2 focus:border-indigo-500 focus:outline-none"
          />
        </label>
        <button
          type="submit"
          disabled={status === "sending"}
          className="w-full rounded-md bg-indigo-600 px-4 py-2 font-medium text-white hover:bg-indigo-500 disabled:opacity-60"
        >
          {labels.sendLink}
        </button>
      </form>
      {status === "error" && <p className="text-sm text-red-600">{labels.error}</p>}
    </div>
  );
}

/** Shown when /auth/callback redirects back with ?error=1 (expired or invalid link). */
export function CallbackError({ message }: { message: string }) {
  const searchParams = useSearchParams();
  if (searchParams.get("error") !== "1") return null;
  return <p className="rounded-md bg-red-50 p-3 text-sm text-red-700">{message}</p>;
}
