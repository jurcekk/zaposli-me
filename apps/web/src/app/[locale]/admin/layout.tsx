import type { Metadata } from "next";
import Link from "next/link";
import { getDictionary, getLocale } from "@/i18n";

export async function generateMetadata(): Promise<Metadata> {
  const dict = await getDictionary();
  return { title: dict.admin.nav, robots: { index: false, follow: false } };
}

export default async function AdminLayout({ children }: LayoutProps<"/[locale]/admin">) {
  const locale = await getLocale();
  const dict = await getDictionary(locale);
  return (
    <div className="mx-auto max-w-6xl px-4 py-8">
      <nav className="mb-6 flex gap-4 border-b border-slate-200 pb-3 text-sm font-medium text-slate-600">
        <Link href={`/${locale}/admin`} className="hover:text-slate-900">
          {dict.admin.overview.title}
        </Link>
        <Link href={`/${locale}/admin/companies`} className="hover:text-slate-900">
          {dict.admin.companies.title}
        </Link>
      </nav>
      {children}
    </div>
  );
}
