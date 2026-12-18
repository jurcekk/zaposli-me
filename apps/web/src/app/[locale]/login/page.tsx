import type { Metadata } from "next";
import { Suspense } from "react";
import { getDictionary, getLocale, t } from "@/i18n";
import { enabledOAuthProviders, localSignInEnabled, OAUTH_PROVIDERS, PROVIDER_NAMES, type OAuthProvider } from "@/lib/auth-providers";
import { CallbackError, LoginForm } from "./login-form";

export async function generateMetadata(): Promise<Metadata> {
  const dict = await getDictionary();
  return { title: dict.auth.title, robots: { index: false } };
}

export default async function LoginPage() {
  const locale = await getLocale();
  const dict = await getDictionary(locale);
  const providerLabels = Object.fromEntries(
    OAUTH_PROVIDERS.map((p) => [p, t(dict.auth.continueWith, { provider: PROVIDER_NAMES[p] })]),
  ) as Record<OAuthProvider, string>;

  return (
    <div className="mx-auto max-w-md px-4 py-16">
      <div className="space-y-6 rounded-lg border border-slate-200 bg-white p-8">
        <div className="space-y-2">
          <h1 className="text-2xl font-bold">{dict.auth.title}</h1>
          <p className="text-sm text-slate-600">{dict.auth.subtitle}</p>
        </div>
        <Suspense fallback={null}>
          <CallbackError message={dict.auth.error} />
        </Suspense>
        <LoginForm
          locale={locale}
          providers={enabledOAuthProviders()}
          providerLabels={providerLabels}
          localSignIn={localSignInEnabled()}
          labels={{ enter: dict.auth.enter, name: dict.auth.name, namePlaceholder: dict.auth.namePlaceholder, or: dict.auth.or, error: dict.auth.error, unavailable: dict.auth.unavailable }}
        />
        <p className="text-xs text-slate-500">{dict.auth.accountNote}</p>
      </div>
    </div>
  );
}
