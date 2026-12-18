export type ScoreLevel = "low" | "fair" | "good" | "great";

export function scoreLevel(score: number): ScoreLevel {
  if (score >= 4.5) return "great";
  if (score >= 3.5) return "good";
  if (score >= 2.5) return "fair";
  return "low";
}

const LEVEL_STYLES: Record<ScoreLevel, { text: string; bg: string; bar: string }> = {
  low: { text: "text-red-700", bg: "bg-red-50 ring-red-200", bar: "bg-red-500" },
  fair: { text: "text-amber-700", bg: "bg-amber-50 ring-amber-200", bar: "bg-amber-500" },
  good: { text: "text-emerald-700", bg: "bg-emerald-50 ring-emerald-200", bar: "bg-emerald-500" },
  great: { text: "text-emerald-800", bg: "bg-emerald-50 ring-emerald-300", bar: "bg-emerald-600" },
};

export function levelStyles(score: number) {
  return LEVEL_STYLES[scoreLevel(score)];
}

export function formatScore(score: number) {
  return score.toFixed(1);
}

export function ScoreBadge({ score }: { score: number }) {
  const styles = levelStyles(score);
  return (
    <span className={`shrink-0 rounded-md px-2 py-1 text-sm font-semibold tabular-nums ring-1 ${styles.bg} ${styles.text}`}>
      {formatScore(score)}
      <span className="font-normal opacity-70">/5</span>
    </span>
  );
}

export function ScoreBar({ score }: { score: number }) {
  return (
    <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100" aria-hidden>
      <div className={`h-full rounded-full ${levelStyles(score).bar}`} style={{ width: `${(score / 5) * 100}%` }} />
    </div>
  );
}
