import type { Metadata } from "next";
import Link from "next/link";
import { getDictionary, getLocale } from "@/i18n";

export async function generateMetadata(): Promise<Metadata> {
  const dict = await getDictionary();
  return { title: dict.crawler.title, robots: { index: false, follow: false } };
}

export default async function CrawlerLayout({ children }: LayoutProps<"/[locale]/crawler">) {
  const locale = await getLocale();
  const dict = await getDictionary(locale);
  return (
    <div className="mx-auto max-w-5xl px-4 py-8">
      <nav className="mb-6 flex gap-4 border-b border-slate-200 pb-3 text-sm font-semibold text-slate-600">
        <Link href={`/${locale}/crawler`} className="hover:text-slate-900">
          {dict.crawler.title}
        </Link>
        <Link href={`/${locale}/crawler/companies`} className="hover:text-slate-900">
          {dict.crawler.companies.title}
        </Link>
      </nav>
      {children}
    </div>
  );
}
