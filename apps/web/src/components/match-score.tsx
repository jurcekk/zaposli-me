import { CircleCheck, Lightbulb, Puzzle, Target, type LucideIcon } from "lucide-react";
import { scoreTier, TIER_STYLES } from "@/components/ui";
import type { Dictionary } from "@/i18n";
import { matchLevel } from "@/lib/matching/rules";
import type { MatchExplanation } from "@/lib/matching/service";

export { matchLevel };

/** Small "87%" pill in the score's color. */
export function MatchBadge({ score, label }: { score: number; label?: string }) {
  return (
    <span title={label} className={`chip shrink-0 font-mono tabular-nums ${TIER_STYLES[scoreTier(score)].chip}`}>
      <Target aria-hidden />
      {score}%
    </span>
  );
}

const LISTS: Record<"matched" | "missing" | "tips", { icon: LucideIcon; iconClass: string; title: string }> = {
  matched: { icon: CircleCheck, iconClass: "text-emerald-400", title: "text-emerald-300" },
  missing: { icon: Puzzle, iconClass: "text-amber-400", title: "text-amber-300" },
  tips: { icon: Lightbulb, iconClass: "text-violet-300", title: "text-violet-300" },
};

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
      <p className="text-fg">{explanation.verdict}</p>
      <div className="grid gap-3 @lg:grid-cols-2">
        {lists.filter((list) => list.items.length > 0).map((list) => {
          const style = LISTS[list.key];
          const Icon = style.icon;
          return (
            <div key={list.key} className={`rounded-lg border border-line bg-raised/60 p-3 ${list.key === "tips" ? "@lg:col-span-2" : ""}`}>
              <p className={`eyebrow mb-2 ${style.title}`}>{list.title}</p>
              <ul className="space-y-1.5">
                {list.items.map((item) => (
                  <li key={item} className="flex gap-2">
                    <Icon aria-hidden className={`mt-0.5 size-4 shrink-0 ${style.iconClass}`} />
                    <span className="text-fg-muted">{item}</span>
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
