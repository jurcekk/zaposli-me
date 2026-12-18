/**
 * Company slugs: must give the same result as company_slug() in crawler/src/crawler/text.py,
 * so a company added in the admin panel and one found by the crawler share one row.
 */

const LEGAL_SUFFIXES =
  /\b(d\.?\s?o\.?\s?o\.?|doo|a\.?d\.?|ltd\.?|llc|inc\.?|gmbh|s\.?r\.?l\.?|ogranak|beograd|novi sad|predstavnistvo|predstavništvo|serbia|srbija)\b/gi;

function stripAccents(value: string): string {
  return value.replace(/đ/g, "dj").replace(/Đ/g, "Dj").normalize("NFKD").replace(/\p{M}/gu, "");
}

function normalizeCompany(name: string): string {
  return stripAccents(name.toLowerCase())
    .replace(LEGAL_SUFFIXES, " ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .join(" ");
}

export function slugify(value: string, maxLength = 80): string {
  const slug = stripAccents(value.toLowerCase())
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return slug.slice(0, maxLength).replace(/-+$/, "") || "job";
}

export function companySlug(name: string): string {
  const normalized = normalizeCompany(name);
  return normalized ? slugify(normalized) : slugify(name);
}
