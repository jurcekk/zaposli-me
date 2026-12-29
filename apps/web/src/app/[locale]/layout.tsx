import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import Link from "next/link";
import { KeyRound } from "lucide-react";
import "../globals.css";
import { locales } from "@/i18n/config";
import { getDictionary, getLocale } from "@/i18n";
import { MainNav } from "@/components/main-nav";
import { REPO_URL } from "@/lib/project";
import { hasOpenAIKey } from "@/lib/ai/client";
import { ErrorTextsProvider } from "@/components/error-card";
import { LanguageSwitch } from "@/components/language-switch";

// Clean, sharp type with Serbian Latin characters (č ć š ž đ); the mono cut is for numbers and code
const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin", "latin-ext"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin", "latin-ext"] });

export async function generateStaticParams() {
  return locales.map((locale) => ({ locale }));
}

export async function generateMetadata(): Promise<Metadata> {
  const dict = await getDictionary();
  return {
    title: { default: dict.meta.title, template: "%s | zaposli-me" },
    description: dict.meta.description,
    robots: { index: false, follow: false },
  };
}

function Logo({ href }: { href: string }) {
  return (
    <Link
      href={href}
      className="inline-flex shrink-0 items-center gap-2 rounded-md focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand-400"
    >
      <span
        aria-hidden
        className="flex size-7 items-center justify-center rounded-md bg-gradient-to-b from-brand-500 to-accent text-sm font-semibold text-white shadow-[inset_0_1px_0_rgb(255_255_255/0.25)]"
      >
        z
      </span>
      <span className="text-[0.9375rem] font-semibold tracking-tight text-fg">zaposli-me</span>
    </Link>
  );
}

export default async function LocaleLayout({ children }: LayoutProps<"/[locale]">) {
  const locale = await getLocale();
  const dict = await getDictionary(locale);

  return (
    <html lang={locale} className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}>
      <body className="min-h-full">
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-3 focus:z-50 focus:rounded-md focus:bg-accent focus:px-3 focus:py-2 focus:text-sm focus:font-medium focus:text-white"
        >
          {dict.nav.skip}
        </a>

        <header className="sticky top-0 z-40 border-b border-line bg-canvas/80 backdrop-blur-md">
          <div className="relative mx-auto flex h-14 max-w-7xl items-center gap-6 px-4 sm:px-6">
            <Logo href={`/${locale}`} />
            <MainNav
              items={[
                { href: `/${locale}`, label: dict.nav.home, icon: "home", exact: true },
                { href: `/${locale}/cv`, label: dict.nav.cv, icon: "cv" },
                { href: `/${locale}/matches`, label: dict.nav.matches, icon: "matches" },
                { href: `/${locale}/jobs`, label: dict.nav.jobs, icon: "jobs" },
                { href: `/${locale}/tracker`, label: dict.nav.tracker, icon: "tracker" },
                { href: `/${locale}/ats`, label: dict.nav.ats, icon: "ats" },
                { href: `/${locale}/crawler`, label: dict.nav.crawler, icon: "crawler", secondary: true },
                { href: `/${locale}/settings`, label: dict.nav.settings, icon: "settings", secondary: true },
              ]}
              label={dict.nav.main}
              menuLabel={dict.nav.menu}
              closeLabel={dict.nav.close}
              footer={<LanguageSwitch label={dict.nav.language} />}
            />
          </div>
        </header>

        <div className="flex min-h-[calc(100dvh-3.5rem)] flex-col">
          {!hasOpenAIKey() && (
            <div className="mx-auto w-full max-w-7xl px-4 pt-4 sm:px-6">
              <div role="alert" className="flex gap-3 rounded-lg border border-amber-400/25 bg-amber-500/[0.07] px-4 py-3 text-sm text-amber-100">
                <KeyRound aria-hidden className="mt-0.5 size-4 shrink-0 text-amber-400" />
                <p>{dict.setup.noKey}</p>
              </div>
            </div>
          )}
          <main id="main" tabIndex={-1} className="flex-1 outline-none">
            <ErrorTextsProvider texts={dict.errors}>{children}</ErrorTextsProvider>
          </main>
          <footer className="border-t border-line">
            <div className="mx-auto flex max-w-7xl flex-col gap-1 px-4 py-6 text-sm text-fg-subtle sm:px-6">
              <p className="font-medium text-fg-muted">zaposli-me · {dict.footer.tagline}</p>
              <p>{dict.footer.sourcesNote}</p>
              <p>
                {dict.footer.openSource}{" "}
                <a href={REPO_URL} target="_blank" rel="noopener noreferrer" className="link">
                  {dict.footer.source}
                </a>
              </p>
            </div>
          </footer>
        </div>
      </body>
    </html>
  );
}
