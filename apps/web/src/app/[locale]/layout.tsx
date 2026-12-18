import type { Metadata } from "next";
import { Geist } from "next/font/google";
import { Suspense } from "react";
import Link from "next/link";
import "../globals.css";
import { locales } from "@/i18n/config";
import { getDictionary, getLocale } from "@/i18n";
import { MainNav } from "@/components/main-nav";
import { REPO_URL } from "@/lib/project";
import { hasOpenAIKey } from "@/lib/ai/client";
import { LanguageSwitch } from "@/components/language-switch";
import { UserMenu } from "@/components/user-menu";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin", "latin-ext"] });

export async function generateStaticParams() {
  return locales.map((locale) => ({ locale }));
}

export async function generateMetadata(): Promise<Metadata> {
  const dict = await getDictionary();
  return {
    title: { default: dict.meta.title, template: "%s | Rezime" },
    description: dict.meta.description,
    metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000"),
  };
}

export default async function LocaleLayout({ children }: LayoutProps<"/[locale]">) {
  const locale = await getLocale();
  const dict = await getDictionary(locale);

  return (
    <html lang={locale} className={`${geistSans.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col bg-slate-50 text-slate-900">
        <header className="border-b border-slate-200 bg-white">
          <div className="relative mx-auto flex max-w-6xl items-center gap-3 px-4 py-3 md:gap-6">
            <Link href={`/${locale}`} className="text-lg font-bold tracking-tight text-indigo-700">
              rezime
            </Link>
            <MainNav
              items={[
                { href: `/${locale}/jobs`, label: dict.nav.jobs },
                { href: `/${locale}/salaries`, label: dict.nav.salaries },
                { href: `/${locale}/matches`, label: dict.nav.matches },
                { href: `/${locale}/cv`, label: dict.nav.cv },
                { href: `/${locale}/tracker`, label: dict.nav.tracker },
                { href: `/${locale}/assistant`, label: dict.nav.assistant },
              ]}
              more={[
                { href: `/${locale}/ats`, label: dict.nav.ats },
                { href: `/${locale}/learn`, label: dict.nav.learn },
              ]}
              moreLabel={dict.nav.more}
              menuLabel={dict.nav.menu}
            >
              <LanguageSwitch label={dict.nav.language} />
            </MainNav>
            <div className="hidden md:block">
              <LanguageSwitch label={dict.nav.language} />
            </div>
            <Suspense fallback={<span className="h-8 w-20" />}>
              <UserMenu locale={locale} loginLabel={dict.nav.login} logoutLabel={dict.nav.logout} adminLabel={dict.admin.nav} settingsLabel={dict.nav.settings} />
            </Suspense>
          </div>
        </header>
        {!hasOpenAIKey() && (
          <div role="alert" className="border-b border-amber-200 bg-amber-50">
            <p className="mx-auto max-w-6xl px-4 py-2 text-sm text-amber-900">{dict.setup.noKey}</p>
          </div>
        )}
        <main className="flex-1">{children}</main>
        <footer className="border-t border-slate-200 bg-white">
          <div className="mx-auto max-w-6xl space-y-1 px-4 py-6 text-sm text-slate-500">
            <p className="font-medium text-slate-700">rezime · {dict.footer.tagline}</p>
            <p>{dict.footer.sourcesNote}</p>
            <p className="pt-2">
              {dict.footer.openSource}{" "}
              <a href={REPO_URL} target="_blank" rel="noopener noreferrer" className="underline hover:text-slate-900">
                {dict.footer.source}
              </a>
            </p>
          </div>
        </footer>
      </body>
    </html>
  );
}
