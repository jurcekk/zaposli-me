import type { Metadata } from "next";
import { TabLinks } from "@/components/tab-links";
import { getDictionary, getLocale } from "@/i18n";

export async function generateMetadata(): Promise<Metadata> {
  const dict = await getDictionary();
  return { title: dict.crawler.title, robots: { index: false, follow: false } };
}

export default async function CrawlerLayout({ children }: LayoutProps<"/[locale]/crawler">) {
  const locale = await getLocale();
  const dict = await getDictionary(locale);
  return (
    <div className="mx-auto max-w-5xl space-y-6 px-4 py-10 sm:px-6">
      <TabLinks
        label={dict.crawler.title}
        tabs={[
          { href: `/${locale}/crawler`, label: dict.crawler.title, exact: true },
          { href: `/${locale}/crawler/companies`, label: dict.crawler.companies.title },
        ]}
      />
      {children}
    </div>
  );
}
