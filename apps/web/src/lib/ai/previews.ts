/**
 * Small previews of AI results that are still arriving: the server turns each partially received JSON
 * object into one of these, and the loading screen shows it. Pure functions with no server imports,
 * so the client can use the types. Partial JSON may cut off anywhere: every field is checked.
 */

type Obj = Record<string, unknown>;
const obj = (value: unknown): Obj => (value && typeof value === "object" && !Array.isArray(value) ? (value as Obj) : {});
const arr = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);
const str = (value: unknown): string | null => (typeof value === "string" && value.trim() ? value : null);
const num = (value: unknown): number | null => (typeof value === "number" && Number.isFinite(value) ? value : null);
const oneOf = <T extends string>(value: unknown, options: readonly T[]): T | null =>
  options.includes(value as T) ? (value as T) : null;

// -- Reading a CV ----------------------------------------------------------------------------
export type ParsePreview = { name: string | null; headline: string | null; jobs: string[]; skills: number; schools: number };

export function previewParsed(partial: unknown): ParsePreview {
  const data = obj(obj(partial).data);
  const basics = obj(data.basics);
  return {
    name: str(basics.name),
    headline: str(basics.headline),
    jobs: arr(data.experience)
      .map((job) => [str(obj(job).title), str(obj(job).company)].filter(Boolean).join(" · "))
      .filter(Boolean),
    skills: arr(data.skills).reduce<number>((sum, group) => sum + arr(obj(group).items).length, 0),
    schools: arr(data.education).length,
  };
}

// -- CV review -------------------------------------------------------------------------------
export const REVIEW_KEYS = ["ats_format", "impact", "market_skills", "local_conventions"] as const;
export type ReviewPreview = {
  scores: { key: (typeof REVIEW_KEYS)[number]; score: number | null }[];
  strengths: number;
  suggestions: number;
};

/** `caps` are the limits the deterministic checks put on each score, so the preview matches the result. */
export function previewReview(partial: unknown, caps: Partial<Record<string, number>> = {}): ReviewPreview {
  const root = obj(partial);
  const scores = obj(root.scores);
  return {
    scores: REVIEW_KEYS.map((key) => {
      const score = num(obj(scores[key]).score);
      return { key, score: score === null ? null : Math.min(caps[key] ?? 5, Math.max(1, Math.round(score))) };
    }),
    strengths: arr(root.strengths).length,
    suggestions: arr(root.suggestions).length,
  };
}

// -- Job match -------------------------------------------------------------------------------
export type MatchPreview = {
  requirements: { requirement: string; met: "yes" | "partly" | "no" | null }[];
  /** Shown only once complete (the next field has started), so a "7" never flashes before "75" */
  score: number | null;
  verdict: string | null;
};

export function previewMatch(partial: unknown): MatchPreview {
  const root = obj(partial);
  const score = num(root.score);
  return {
    requirements: arr(root.requirements)
      .map((item) => ({ requirement: str(obj(item).requirement) ?? "", met: oneOf(obj(item).met, ["yes", "partly", "no"] as const) }))
      .filter((item) => item.requirement),
    score: score !== null && "verdict" in root ? Math.min(100, Math.max(0, Math.round(score))) : null,
    verdict: str(root.verdict),
  };
}

/** Several jobs scored one after another (the "For you" page). */
export type BatchPreview = { total: number; items: { title: string; company: string; score: number }[] };

// -- Tailored CV -------------------------------------------------------------------------------
export type TailorPreview = { changes: number; latest: string | null };

export function previewTailor(partial: unknown): TailorPreview {
  const root = obj(partial);
  const rewrites = [root.headline, root.summary, ...arr(root.bullets)].map(obj).filter((item) => str(item.after));
  const skills = arr(root.add_skills).map((item) => str(obj(item).skill)).filter(Boolean) as string[];
  const lastRewrite = rewrites.length ? str(rewrites[rewrites.length - 1].after) : null;
  return { changes: rewrites.length + skills.length, latest: skills.length ? `+ ${skills[skills.length - 1]}` : lastRewrite };
}

// -- Cover letter ----------------------------------------------------------------------------
export type LetterPreview = { paragraphs: string[] };

export function previewLetter(partial: unknown): LetterPreview {
  const root = obj(partial);
  return {
    paragraphs: [str(root.greeting), ...arr(root.body).map(str), str(root.closing)].filter((p): p is string => p !== null),
  };
}

export type RewritePreview = { paragraph: string };

export function previewRewrite(partial: unknown): RewritePreview {
  return { paragraph: str(obj(partial).paragraph) ?? "" };
}

// -- ATS check -------------------------------------------------------------------------------
export type AtsPreview = {
  title: string | null;
  keywords: { keyword: string; importance: "must" | "nice" | null; inCv: "yes" | "related" | "no" | null }[];
};

export function previewAts(partial: unknown): AtsPreview {
  const root = obj(partial);
  return {
    title: str(root.job_title),
    keywords: arr(root.keywords)
      .map((item) => ({
        keyword: str(obj(item).keyword) ?? "",
        importance: oneOf(obj(item).importance, ["must", "nice"] as const),
        inCv: oneOf(obj(item).in_cv, ["yes", "related", "no"] as const),
      }))
      .filter((item) => item.keyword),
  };
}
