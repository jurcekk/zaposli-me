import { Award, Gauge, ThumbsUp, TrendingUp, type LucideIcon } from "lucide-react";
import { ProgressBar, Stars, type BarColor } from "@/components/ui";

export type ScoreLevel = "low" | "fair" | "good" | "great";

export function scoreLevel(score: number): ScoreLevel {
  if (score >= 4.5) return "great";
  if (score >= 3.5) return "good";
  if (score >= 2.5) return "fair";
  return "low";
}

const LEVEL_STYLES: Record<ScoreLevel, { text: string; tone: string; bar: BarColor; icon: LucideIcon }> = {
  low: { text: "text-rose-400", tone: "tone-danger", bar: "danger", icon: TrendingUp },
  fair: { text: "text-amber-400", tone: "tone-warning", bar: "warning", icon: Gauge },
  good: { text: "text-brand-400", tone: "tone-brand", bar: "brand", icon: ThumbsUp },
  great: { text: "text-emerald-400", tone: "tone-success", bar: "success", icon: Award },
};

/** Confetti is kept for big moments: a CV the review rates as excellent. */
export function isTopScore(score: number | undefined): boolean {
  return score !== undefined && scoreLevel(score) === "great";
}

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
    <span className="inline-flex shrink-0 items-center gap-2 rounded-md bg-white/[0.04] px-2.5 py-1 ring-1 ring-inset ring-line">
      <Stars value={score} size="sm" />
      <span className={`font-mono text-sm font-medium tabular-nums ${styles.text}`}>{formatScore(score)}</span>
    </span>
  );
}

export function ScoreBar({ score }: { score: number }) {
  return <ProgressBar value={score / 5} color={levelStyles(score).bar} size="sm" />;
}
