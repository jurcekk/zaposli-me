export const locales = ["sr", "en"] as const;
export type Locale = (typeof locales)[number];
export const defaultLocale: Locale = "sr";

export function isLocale(value: string | undefined | null): value is Locale {
  return !!value && (locales as readonly string[]).includes(value);
}

/** Locale used to format dates and numbers (Serbian in Latin script). */
export const intlLocale: Record<Locale, string> = {
  sr: "sr-Latn-RS",
  en: "en-GB",
};
