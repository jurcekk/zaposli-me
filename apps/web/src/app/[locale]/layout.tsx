import type { Metadata } from "next";
import { Geist } from "next/font/google";
import { Suspense } from "react";
import Link from "next/link";
import "../globals.css";
import { locales } from "@/i18n/config";
import { getDictionary, getLocale } from "@/i18n";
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
          <div className="mx-auto flex max-w-6xl items-center gap-6 px-4 py-3">
            <Link href={`/${locale}`} className="text-lg font-bold tracking-tight text-indigo-700">
              rezime
            </Link>
            <nav className="flex flex-1 items-center gap-4 text-sm font-medium text-slate-600">
              <Link href={`/${locale}/jobs`} className="hover:text-slate-900">
                {dict.nav.jobs}
              </Link>
              <Link href={`/${locale}/salaries`} className="hover:text-slate-900">
                {dict.nav.salaries}
              </Link>
              <Link href={`/${locale}/matches`} className="hover:text-slate-900">
                {dict.nav.matches}
              </Link>
              <Link href={`/${locale}/cv`} className="hover:text-slate-900">
                {dict.nav.cv}
              </Link>
              <Link href={`/${locale}/tracker`} className="hover:text-slate-900">
                {dict.nav.tracker}
              </Link>
              <Link href={`/${locale}/ats`} className="hover:text-slate-900">
                {dict.nav.ats}
              </Link>
              <Link href={`/${locale}/learn`} className="hover:text-slate-900">
                {dict.nav.learn}
              </Link>
            </nav>
            <LanguageSwitch label={dict.nav.language} />
            <Suspense fallback={<span className="h-8 w-20" />}>
              <UserMenu locale={locale} loginLabel={dict.nav.login} logoutLabel={dict.nav.logout} adminLabel={dict.admin.nav} settingsLabel={dict.nav.settings} />
            </Suspense>
          </div>
        </header>
        <main className="flex-1">{children}</main>
        <footer className="border-t border-slate-200 bg-white">
          <div className="mx-auto max-w-6xl space-y-1 px-4 py-6 text-sm text-slate-500">
            <p className="font-medium text-slate-700">rezime · {dict.footer.tagline}</p>
            <p>{dict.footer.sourcesNote}</p>
          </div>
        </footer>
      </body>
    </html>
  );
}
