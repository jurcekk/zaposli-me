import { ProgressBar, Stars, type BarColor } from "@/components/ui";

export type ScoreLevel = "low" | "fair" | "good" | "great";

export function scoreLevel(score: number): ScoreLevel {
  if (score >= 4.5) return "great";
  if (score >= 3.5) return "good";
  if (score >= 2.5) return "fair";
  return "low";
}

const LEVEL_STYLES: Record<ScoreLevel, { text: string; bg: string; bar: BarColor; emoji: string }> = {
  low: { text: "text-rose-600", bg: "bg-rose-50 ring-rose-200", bar: "danger", emoji: "🌱" },
  fair: { text: "text-amber-600", bg: "bg-amber-50 ring-amber-200", bar: "warning", emoji: "💪" },
  good: { text: "text-brand-600", bg: "bg-brand-50 ring-brand-200", bar: "brand", emoji: "👍" },
  great: { text: "text-emerald-600", bg: "bg-emerald-50 ring-emerald-200", bar: "success", emoji: "🏆" },
};

export function levelStyles(score: number) {
  return LEVEL_STYLES[scoreLevel(score)];
}

export function formatScore(score: number) {
  return score.toFixed(1);
}

/** Compact score for lists: stars plus the number. */
export function ScoreBadge({ score }: { score: number }) {
  const styles = levelStyles(score);
  return (
    <span className={`inline-flex shrink-0 items-center gap-2 rounded-2xl px-3 py-1.5 ring-2 ${styles.bg}`}>
      <Stars value={score} size="sm" />
      <span className={`text-sm font-black tabular-nums ${styles.text}`}>{formatScore(score)}</span>
    </span>
  );
}

export function ScoreBar({ score }: { score: number }) {
  return <ProgressBar value={score / 5} color={levelStyles(score).bar} size="sm" />;
}
