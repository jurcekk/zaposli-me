import { locale as localeParam } from "next/root-params";
import { notFound } from "next/navigation";
import { isLocale, type Locale } from "./config";
import type sr from "./dictionaries/sr.json";

export type Dictionary = typeof sr;

const dictionaries: Record<Locale, () => Promise<Dictionary>> = {
  sr: () => import("./dictionaries/sr.json").then((m) => m.default),
  en: () => import("./dictionaries/en.json").then((m) => m.default),
};

/** Current locale from the URL (/sr/... or /en/...). Server Components only. */
export async function getLocale(): Promise<Locale> {
  const value = await localeParam();
  if (!isLocale(value)) notFound();
  return value;
}

export async function getDictionary(locale?: Locale): Promise<Dictionary> {
  return dictionaries[locale ?? (await getLocale())]();
}

/** Plural form for a count: in Serbian 1/21/31 -> "one" (oglas), otherwise "other" (oglasa). */
export function plural(forms: { one: string; other: string }, count: number, locale: Locale): string {
  const rule = new Intl.PluralRules(locale === "sr" ? "sr-Latn" : "en").select(count);
  return t(rule === "one" ? forms.one : forms.other, { count });
}

/** Replace {placeholder} values in a translation. */
export function t(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (_, key) => String(values[key] ?? `{${key}}`));
}
