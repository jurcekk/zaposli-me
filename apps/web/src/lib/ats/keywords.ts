import { mentionsTechnology } from "@/lib/resume/schema";

/**
 * ATS keyword coverage. Applicant tracking systems match words, so a keyword counts as found only when
 * the CV contains it literally; experience the AI sees under other words counts partly (a person may
 * have it, but an ATS may not recognize it).
 */

export type KeywordFound = "yes" | "partly" | "no";
export type AtsKeyword = { keyword: string; importance: "must" | "nice"; found: KeywordFound; where: string | null };
export type ProposedKeyword = { keyword: string; importance: "must" | "nice"; in_cv: "yes" | "related" | "no"; where: string | null };

export const MAX_KEYWORDS = 25;

/** The page wraps quotes in „…“ itself: drop quote marks the model already added. */
function unquote(text: string | null): string | null {
  const trimmed = text?.trim().replace(/^["'„“”‘’«»]+|["'„“”‘’«»]+$/g, "").trim();
  return trimmed || null;
}

export function resolveKeywords(proposed: ProposedKeyword[], cvText: string): AtsKeyword[] {
  const seen = new Set<string>();
  const keywords: AtsKeyword[] = [];
  for (const item of proposed) {
    const keyword = item.keyword.trim();
    const key = keyword.toLowerCase();
    if (!keyword || seen.has(key) || keyword.split(/\s+/).length > 5) continue;
    seen.add(key);
    const literal = mentionsTechnology(cvText, keyword);
    const found: KeywordFound = literal ? "yes" : item.in_cv === "no" ? "no" : "partly";
    keywords.push({ keyword, importance: item.importance, found, where: found === "no" ? null : unquote(item.where) });
    if (keywords.length === MAX_KEYWORDS) break;
  }
  // Must-haves first, then what's missing, so the gaps are on top
  const rank = { no: 0, partly: 1, yes: 2 };
  return keywords.sort((a, b) =>
    a.importance !== b.importance ? (a.importance === "must" ? -1 : 1) : rank[a.found] - rank[b.found],
  );
}

/** Weighted coverage: must-haves count double; a partial match counts 40%. */
export function atsScore(keywords: AtsKeyword[]): number {
  let total = 0;
  let covered = 0;
  for (const keyword of keywords) {
    const weight = keyword.importance === "must" ? 2 : 1;
    total += weight;
    covered += weight * (keyword.found === "yes" ? 1 : keyword.found === "partly" ? 0.4 : 0);
  }
  return total ? Math.round((100 * covered) / total) : 0;
}
