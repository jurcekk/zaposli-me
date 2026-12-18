import Link from "next/link";
import { locale as localeParam } from "next/root-params";
import { getDictionary } from "@/i18n";
import { defaultLocale, isLocale } from "@/i18n/config";

export default async function NotFound() {
  // Read the root param directly: getLocale() itself calls notFound() for unknown locales.
  const value = await localeParam();
  const locale = isLocale(value) ? value : defaultLocale;
  const dict = await getDictionary(locale);
  return (
    <div className="mx-auto max-w-xl px-4 py-24 text-center">
      <h1 className="text-2xl font-bold">404</h1>
      <p className="mt-2 text-slate-600">{dict.notFound.text}</p>
      <Link href={`/${locale}/jobs`} className="mt-6 inline-block text-indigo-700 hover:underline">
        {dict.notFound.back} →
      </Link>
    </div>
  );
}
