import type { ResumeData } from "./schema";

/**
 * Deterministic CV checks: facts code can establish without AI. They are shown to the user as a
 * checklist, passed to the AI review as ground truth, and cap the category scores (see scoreCaps).
 */

export type CheckStatus = "pass" | "warn" | "fail";
export type CheckKey =
  | "length"
  | "contact"
  | "links"
  | "sections"
  | "summary"
  | "experience_dates"
  | "quantified"
  | "jmbg"
  | "personal_data"
  | "photo";
export type CheckResult = { key: CheckKey; status: CheckStatus; value?: number | string[] };

/** What the file itself tells us (filled by extractResumeFile). */
export type FileFacts = {
  kind: "pdf" | "docx" | "builder"; // builder: written or edited in the CV editor
  pages: number | null;
  words: number;
  hasPhoto: boolean;
  links: string[];
  isLinkedInExport: boolean;
};

export const PERSONAL_DATA_PATTERNS: Record<string, RegExp> = {
  birth_date:
    /datum\s+ro[dđ]j?enja|godina\s+ro[dđ]j?enja|\bro[dđ]j?en[a]?\b\s*[:,]?\s*\d|date\s+of\s+birth|birth\s*date|\bD\.?O\.?B\.?\b|\bborn\b\s*(on|in)?\s*:?\s*\d|датум\s+рођења|рођен[а]?\s*[:,]?\s*\d/iu,
  marital_status:
    /bra[cč]no\s+stanje|marital\s+status|\b(o[zž]enjen|neo[zž]enjen|udata|neudata|razveden[a]?)\b|брачно\s+стање|ожењен|удата/iu,
  nationality: /dr[zž]avljanstv|nacionalnost|nationality|citizenship|држављанств|националност/iu,
};

const EMAIL = /[\w.+-]+@[\w-]+(\.[\w-]+)+/;
const PHONE = /(\+|00)\d{2,3}[\s/.-]?\(?\d{1,3}\)?[\s/.-]?\d{3}[\s/.-]?\d{2,4}|\b0\d{2}[\s/.-]?\d{3}[\s/.-]?\d{3,4}\b/;
const PROFILE_LINK = /linkedin\.com\/in\/|github\.com\/[\w-]+|gitlab\.com\/[\w-]+/i;
const HAS_NUMBER = /\d|%|\b(one|two|three|four|five|six|seven|eight|nine|ten|jedan|dva|tri|četiri|pet|deset)\b/i;

/** Serbian (and ex-Yugoslav) personal ID number with a valid date and control digit. */
export function findJmbg(text: string): string | null {
  for (const match of text.matchAll(/(?<!\d)\d{13}(?!\d)/g)) {
    const d = match[0].split("").map(Number);
    const day = d[0] * 10 + d[1];
    const month = d[2] * 10 + d[3];
    if (day < 1 || day > 31 || month < 1 || month > 12) continue;
    const sum = 7 * (d[0] + d[6]) + 6 * (d[1] + d[7]) + 5 * (d[2] + d[8]) + 4 * (d[3] + d[9]) + 3 * (d[4] + d[10]) + 2 * (d[5] + d[11]);
    let control = 11 - (sum % 11);
    if (control > 9) control = 0;
    if (control === d[12]) return match[0];
  }
  return null;
}

export function findPersonalData(text: string): string[] {
  return Object.entries(PERSONAL_DATA_PATTERNS)
    .filter(([, pattern]) => pattern.test(text))
    .map(([key]) => key);
}

function lengthCheck(facts: FileFacts): CheckResult {
  if (facts.pages != null) {
    const status = facts.pages <= 2 ? "pass" : facts.pages === 3 ? "warn" : "fail";
    return { key: "length", status, value: facts.pages };
  }
  // DOCX has no page count: about 450 words fit on a page
  const pages = Math.max(1, Math.ceil(facts.words / 450));
  return { key: "length", status: pages <= 2 ? "pass" : pages === 3 ? "warn" : "fail", value: pages };
}

export function runChecks(text: string, facts: FileFacts, data: ResumeData, seniority: string): CheckResult[] {
  const results: CheckResult[] = [lengthCheck(facts)];

  const hasEmail = Boolean(data.basics.email) || EMAIL.test(text);
  const hasPhone = Boolean(data.basics.phone) || PHONE.test(text);
  results.push({ key: "contact", status: hasEmail && hasPhone ? "pass" : hasEmail || hasPhone ? "warn" : "fail" });

  const links = [...facts.links, ...data.basics.links.map((link) => link.url), text];
  results.push({ key: "links", status: links.some((link) => PROFILE_LINK.test(link)) ? "pass" : "warn" });

  const missing = [
    data.experience.length === 0 && !["intern", "junior"].includes(seniority) ? "experience" : null,
    data.education.length === 0 ? "education" : null,
    data.skills.every((group) => group.items.length === 0) ? "skills" : null,
  ].filter((item): item is string => item !== null);
  results.push({ key: "sections", status: missing.length === 0 ? "pass" : missing.includes("skills") ? "fail" : "warn", value: missing });

  results.push({ key: "summary", status: data.basics.summary || data.basics.headline ? "pass" : "warn" });

  if (data.experience.length > 0) {
    const undated = data.experience.filter((job) => !job.start).length;
    results.push({ key: "experience_dates", status: undated === 0 ? "pass" : "warn", value: undated });
  }

  const bullets = data.experience.flatMap((job) => job.bullets);
  if (bullets.length >= 3) {
    const share = Math.round((100 * bullets.filter((bullet) => HAS_NUMBER.test(bullet)).length) / bullets.length);
    results.push({ key: "quantified", status: share >= 30 ? "pass" : share >= 10 ? "warn" : "fail", value: share });
  }

  results.push({ key: "jmbg", status: findJmbg(text) ? "fail" : "pass" });
  const personal = findPersonalData(text);
  results.push({ key: "personal_data", status: personal.length === 0 ? "pass" : "warn", value: personal });
  results.push({ key: "photo", status: facts.hasPhoto ? "warn" : "pass" });
  return results;
}

export const REVIEW_CATEGORIES = ["ats_format", "impact", "market_skills", "local_conventions"] as const;
export type ReviewCategory = (typeof REVIEW_CATEGORIES)[number];
export const CATEGORY_WEIGHTS: Record<ReviewCategory, number> = {
  ats_format: 0.25,
  impact: 0.35,
  market_skills: 0.25,
  local_conventions: 0.15,
};

/** Highest score a category can get given the checks, so the AI can't overlook a hard problem. */
export function scoreCaps(checks: CheckResult[]): Record<ReviewCategory, number> {
  const status = (key: CheckKey) => checks.find((check) => check.key === key)?.status;
  const personal = checks.find((check) => check.key === "personal_data")?.value;
  const caps: Record<ReviewCategory, number> = { ats_format: 5, impact: 5, market_skills: 5, local_conventions: 5 };
  if (status("contact") === "fail") caps.ats_format = Math.min(caps.ats_format, 2);
  if (status("length") === "fail" || status("sections") === "fail") caps.ats_format = Math.min(caps.ats_format, 3);
  if (status("quantified") === "fail") caps.impact = Math.min(caps.impact, 3);
  if (status("jmbg") === "fail") caps.local_conventions = 1;
  else if (Array.isArray(personal) && personal.length >= 2) caps.local_conventions = Math.min(caps.local_conventions, 3);
  else if (Array.isArray(personal) && personal.length === 1) caps.local_conventions = Math.min(caps.local_conventions, 4);
  return caps;
}

/** Weighted average of the category scores, one decimal, within 1–5. */
export function overallScore(scores: Record<ReviewCategory, number>): number {
  const total = REVIEW_CATEGORIES.reduce((sum, key) => sum + scores[key] * CATEGORY_WEIGHTS[key], 0);
  return Math.min(5, Math.max(1, Math.round(total * 10) / 10));
}
