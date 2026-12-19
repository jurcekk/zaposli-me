import Link from "next/link";
import { ArrowRight, Compass } from "lucide-react";
import { IconTile } from "@/components/ui";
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
      <IconTile icon={Compass} color="slate" size="lg" />
      <h1 className="mt-6 text-5xl font-semibold tracking-tight tabular-nums text-fg">404</h1>
      <p className="mt-3 text-fg-muted">{dict.notFound.text}</p>
      <Link href={`/${locale}/jobs`} className="btn btn-primary mt-8">
        {dict.notFound.back}
        <ArrowRight aria-hidden />
      </Link>
    </div>
  );
}
