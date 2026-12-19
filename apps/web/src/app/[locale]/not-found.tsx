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
    <div className="mx-auto flex max-w-xl flex-col items-center px-4 py-24 text-center">
      <span aria-hidden className="animate-float text-7xl">
        🧭
      </span>
      <h1 className="mt-4 text-6xl font-black text-brand-600">404</h1>
      <p className="mt-2 text-lg font-bold text-slate-600">{dict.notFound.text}</p>
      <Link href={`/${locale}/jobs`} className="btn btn-primary mt-8">
        {dict.notFound.back} →
      </Link>
    </div>
  );
}
