import type { Dictionary } from "@/i18n";
import type { MatchExplanation } from "@/lib/matching/service";

export type MatchLevel = "strong" | "good" | "partial" | "weak";

export function matchLevel(score: number): MatchLevel {
  if (score >= 85) return "strong";
  if (score >= 70) return "good";
  if (score >= 50) return "partial";
  return "weak";
}

const STYLES: Record<MatchLevel, string> = {
  strong: "bg-emerald-50 text-emerald-800 ring-emerald-200",
  good: "bg-emerald-50 text-emerald-700 ring-emerald-100",
  partial: "bg-amber-50 text-amber-800 ring-amber-200",
  weak: "bg-slate-100 text-slate-600 ring-slate-200",
};

export function MatchBadge({ score, label }: { score: number; label?: string }) {
  return (
    <span
      title={label}
      className={`inline-flex shrink-0 items-center rounded-full px-2 py-0.5 text-xs font-semibold tabular-nums ring-1 ${STYLES[matchLevel(score)]}`}
    >
      {score}%
    </span>
  );
}

export function MatchDetails({ explanation, dict, compact = false }: { explanation: MatchExplanation; dict: Dictionary; compact?: boolean }) {
  const text = dict.matches;
  const lists = [
    { title: text.matched, items: explanation.matched, icon: "✓", className: "text-emerald-600" },
    { title: text.missing, items: explanation.missing, icon: "–", className: "text-amber-600" },
    ...(compact ? [] : [{ title: text.tips, items: explanation.tips, icon: "→", className: "text-indigo-600" }]),
  ].filter((list) => list.items.length > 0);
  return (
    <div className="space-y-3 text-sm">
      <p className="text-slate-700">{explanation.verdict}</p>
      <div className={`grid gap-3 ${compact ? "sm:grid-cols-2" : ""}`}>
        {lists.map((list) => (
          <div key={list.title}>
            <p className="mb-1 text-xs font-medium uppercase tracking-wide text-slate-500">{list.title}</p>
            <ul className="space-y-0.5">
              {list.items.map((item) => (
                <li key={item} className="flex gap-2">
                  <span className={`shrink-0 font-bold ${list.className}`} aria-hidden>
                    {list.icon}
                  </span>
                  <span className="text-slate-700">{item}</span>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </div>
  );
}
