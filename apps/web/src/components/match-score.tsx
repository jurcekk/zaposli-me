import { scoreTier, TIER_STYLES } from "@/components/ui";
import type { Dictionary } from "@/i18n";
import { matchLevel } from "@/lib/matching/rules";
import type { MatchExplanation } from "@/lib/matching/service";

export { matchLevel };

/** Small "87%" pill in the score's color. */
export function MatchBadge({ score, label }: { score: number; label?: string }) {
  return (
    <span title={label} className={`chip shrink-0 font-black tabular-nums ${TIER_STYLES[scoreTier(score)].chip}`}>
      🎯 {score}%
    </span>
  );
}

const LISTS = {
  matched: { icon: "✅", box: "border-emerald-100 bg-emerald-50/60", title: "text-emerald-700" },
  missing: { icon: "🧩", box: "border-amber-100 bg-amber-50/60", title: "text-amber-700" },
  tips: { icon: "💡", box: "border-violet-100 bg-violet-50/60", title: "text-violet-700" },
} as const;

/** The AI's explanation of a match: verdict, what fits, what is missing, and (in full) how to close the gap. */
export function MatchDetails({ explanation, dict, compact = false }: { explanation: MatchExplanation; dict: Dictionary; compact?: boolean }) {
  const text = dict.matches;
  const lists: { key: keyof typeof LISTS; title: string; items: string[] }[] = [
    { key: "matched", title: text.matched, items: explanation.matched },
    { key: "missing", title: text.missing, items: explanation.missing },
  ];
  if (!compact) lists.push({ key: "tips", title: text.tips, items: explanation.tips });
  return (
    <div className="@container space-y-3 text-sm">
      <p className="font-semibold text-slate-700">{explanation.verdict}</p>
      <div className="grid gap-3 @lg:grid-cols-2">
        {lists.filter((list) => list.items.length > 0).map((list) => {
          const style = LISTS[list.key];
          return (
            <div key={list.key} className={`rounded-2xl border-2 p-3 ${style.box} ${list.key === "tips" ? "@lg:col-span-2" : ""}`}>
              <p className={`mb-1.5 text-xs font-extrabold uppercase tracking-wide ${style.title}`}>{list.title}</p>
              <ul className="space-y-1">
                {list.items.map((item) => (
                  <li key={item} className="flex gap-2">
                    <span className="shrink-0" aria-hidden>
                      {style.icon}
                    </span>
                    <span className="text-slate-700">{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
      </div>
    </div>
  );
}
