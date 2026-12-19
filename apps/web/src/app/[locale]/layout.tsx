import type { Metadata } from "next";
import { Nunito } from "next/font/google";
import Link from "next/link";
import "../globals.css";
import { locales } from "@/i18n/config";
import { getDictionary, getLocale } from "@/i18n";
import { MainNav } from "@/components/main-nav";
import { REPO_URL } from "@/lib/project";
import { hasOpenAIKey } from "@/lib/ai/client";
import { LanguageSwitch } from "@/components/language-switch";

// Rounded, friendly type with Serbian Latin characters (č ć š ž đ)
const nunito = Nunito({ variable: "--font-nunito", subsets: ["latin", "latin-ext"] });

export async function generateStaticParams() {
  return locales.map((locale) => ({ locale }));
}

export async function generateMetadata(): Promise<Metadata> {
  const dict = await getDictionary();
  return {
    title: { default: dict.meta.title, template: "%s | rezime" },
    description: dict.meta.description,
    robots: { index: false, follow: false },
  };
}

function Logo({ href }: { href: string }) {
  return (
    <Link href={href} className="group inline-flex items-center gap-2.5">
      <span
        aria-hidden
        className="flex size-10 items-center justify-center rounded-2xl bg-brand-500 text-xl font-black text-white shadow-[0_4px_0_var(--color-brand-700)] transition-transform group-hover:-rotate-6"
      >
        r
      </span>
      <span className="text-2xl font-black tracking-tight text-brand-600">rezime</span>
    </Link>
  );
}

export default async function LocaleLayout({ children }: LayoutProps<"/[locale]">) {
  const locale = await getLocale();
  const dict = await getDictionary(locale);
  const language = <LanguageSwitch label={dict.nav.language} />;

  return (
    <html lang={locale} className={`${nunito.variable} h-full antialiased`}>
      <body className="min-h-full bg-slate-50 text-slate-800">
        {/* Phones: top bar (navigation is the tab bar at the bottom) */}
        <header className="sticky top-0 z-20 flex items-center justify-between border-b-2 border-slate-200 bg-white/95 px-4 py-2.5 backdrop-blur lg:hidden">
          <Logo href={`/${locale}`} />
          {language}
        </header>

        <aside className="lg:fixed lg:inset-y-0 lg:left-0 lg:z-20 lg:flex lg:w-64 lg:flex-col lg:gap-8 lg:overflow-y-auto lg:border-r-2 lg:border-slate-200 lg:bg-white lg:px-4 lg:py-6">
          <div className="hidden px-3 lg:block">
            <Logo href={`/${locale}`} />
          </div>
          <MainNav
            items={[
              { href: `/${locale}`, label: dict.nav.home, icon: "🏠", exact: true },
              { href: `/${locale}/cv`, label: dict.nav.cv, icon: "📄" },
              { href: `/${locale}/matches`, label: dict.nav.matches, icon: "🎯" },
              { href: `/${locale}/jobs`, label: dict.nav.jobs, icon: "💼" },
              { href: `/${locale}/tracker`, label: dict.nav.tracker, icon: "📋" },
              { href: `/${locale}/crawler`, label: dict.nav.crawler, icon: "🚀" },
              { href: `/${locale}/ats`, label: dict.nav.ats, icon: "🔍" },
              { href: `/${locale}/settings`, label: dict.nav.settings, icon: "⚙️" },
            ]}
            tabs={5}
            moreLabel={dict.nav.more}
            closeLabel={dict.nav.close}
            footer={language}
          />
        </aside>

        <div className="flex min-h-screen flex-col pb-24 lg:pb-0 lg:pl-64">
          {!hasOpenAIKey() && (
            <div role="alert" className="mx-4 mt-4 flex gap-3 rounded-2xl border-2 border-amber-200 bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-900 lg:mx-8">
              <span aria-hidden className="text-lg">🔑</span>
              <p>{dict.setup.noKey}</p>
            </div>
          )}
          <main className="flex-1">{children}</main>
          <footer className="px-4 py-8 text-sm text-slate-400 lg:px-8">
            <div className="mx-auto max-w-5xl space-y-1">
              <p className="font-bold text-slate-500">rezime · {dict.footer.tagline}</p>
              <p>{dict.footer.sourcesNote}</p>
              <p>
                {dict.footer.openSource}{" "}
                <a href={REPO_URL} target="_blank" rel="noopener noreferrer" className="font-bold underline hover:text-slate-600">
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
