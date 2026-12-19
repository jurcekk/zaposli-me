import type { ReactNode } from "react";

/** Building blocks of the playful look. Server-safe: no hooks (animated pieces live in fx.tsx). */

/** Marks anything the AI produces or does. */
export function AiBadge({ label = "AI", className = "" }: { label?: string; className?: string }) {
  return (
    <span
      className={`chip bg-gradient-to-r from-violet-100 to-fuchsia-100 text-violet-700 ring-1 ring-violet-200 ${className}`}
    >
      <span aria-hidden>✨</span>
      {label}
    </span>
  );
}

const TILE_COLORS = {
  brand: "bg-brand-100 ring-brand-200",
  violet: "bg-violet-100 ring-violet-200",
  amber: "bg-amber-100 ring-amber-200",
  emerald: "bg-emerald-100 ring-emerald-200",
  rose: "bg-rose-100 ring-rose-200",
  slate: "bg-slate-100 ring-slate-200",
  sky: "bg-sky-100 ring-sky-200",
  orange: "bg-orange-100 ring-orange-200",
} as const;
export type TileColor = keyof typeof TILE_COLORS;

/** An emoji in a rounded, colored square. */
export function IconTile({
  icon,
  color = "brand",
  size = "md",
  className = "",
}: {
  icon: string;
  color?: TileColor;
  size?: "sm" | "md" | "lg";
  className?: string;
}) {
  const sizes = { sm: "size-8 text-base rounded-xl", md: "size-11 text-xl rounded-2xl", lg: "size-16 text-3xl rounded-3xl" };
  return (
    <span aria-hidden className={`inline-flex shrink-0 items-center justify-center ring-2 ${TILE_COLORS[color]} ${sizes[size]} ${className}`}>
      {icon}
    </span>
  );
}

/** Page heading with an icon tile; children go on the right (actions). */
export function PageHeader({
  icon,
  color = "brand",
  title,
  subtitle,
  children,
}: {
  icon: string;
  color?: TileColor;
  title: ReactNode;
  subtitle?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <header className="flex flex-wrap items-start gap-4">
      <IconTile icon={icon} color={color} size="lg" className="animate-pop" />
      <div className="min-w-0 flex-1 space-y-1">
        <h1 className="page-title">{title}</h1>
        {subtitle && <p className="max-w-2xl text-slate-500">{subtitle}</p>}
      </div>
      {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
    </header>
  );
}

const BAR_FILLS = {
  brand: "bg-brand-500",
  ai: "bg-gradient-to-r from-violet-500 via-fuchsia-500 to-brand-500",
  success: "bg-emerald-500",
  warning: "bg-amber-400",
  danger: "bg-rose-500",
} as const;
export type BarColor = keyof typeof BAR_FILLS;

/** Thick rounded progress bar with a glossy highlight. value: 0..1 */
export function ProgressBar({
  value,
  color = "brand",
  size = "md",
  label,
  className = "",
}: {
  value: number;
  color?: BarColor;
  size?: "sm" | "md" | "lg";
  label?: string;
  className?: string;
}) {
  const pct = Math.round(Math.min(1, Math.max(0, value)) * 100);
  const heights = { sm: "h-2.5", md: "h-4", lg: "h-5" };
  return (
    <div
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={pct}
      aria-label={label}
      className={`relative w-full overflow-hidden rounded-full bg-slate-200 ${heights[size]} ${className}`}
    >
      <div
        className={`relative h-full rounded-full transition-[width] duration-500 ease-out ${BAR_FILLS[color]}`}
        style={{ width: `${pct}%` }}
      >
        <span className="absolute inset-x-2 top-[3px] h-[28%] rounded-full bg-white/35" />
      </div>
    </div>
  );
}

/** Color tier for a 0-100 score. */
export function scoreTier(score: number): "great" | "good" | "fair" | "low" {
  if (score >= 80) return "great";
  if (score >= 65) return "good";
  if (score >= 45) return "fair";
  return "low";
}

export const TIER_STYLES = {
  great: { text: "text-emerald-600", ring: "stroke-emerald-500", chip: "bg-emerald-100 text-emerald-800", bar: "success" },
  good: { text: "text-brand-600", ring: "stroke-brand-500", chip: "bg-brand-100 text-brand-800", bar: "brand" },
  fair: { text: "text-amber-600", ring: "stroke-amber-400", chip: "bg-amber-100 text-amber-800", bar: "warning" },
  low: { text: "text-rose-600", ring: "stroke-rose-500", chip: "bg-rose-100 text-rose-800", bar: "danger" },
} as const;

/** 1-5 stars with partial fill, e.g. 3.6 */
export function Stars({ value, max = 5, size = "md" }: { value: number; max?: number; size?: "sm" | "md" | "lg" }) {
  const sizes = { sm: "text-base", md: "text-2xl", lg: "text-4xl" };
  return (
    <span className={`inline-flex gap-0.5 ${sizes[size]}`} aria-hidden>
      {Array.from({ length: max }, (_, i) => {
        const fill = Math.min(1, Math.max(0, value - i));
        return (
          <span key={i} className="relative inline-block leading-none" style={{ animationDelay: `${i * 90}ms` }}>
            <span className="text-slate-200">★</span>
            <span className="absolute inset-0 overflow-hidden text-amber-400" style={{ width: `${fill * 100}%` }}>
              ★
            </span>
          </span>
        );
      })}
    </span>
  );
}

/** Friendly empty state. */
export function EmptyState({ icon, title, children }: { icon: string; title: ReactNode; children?: ReactNode }) {
  return (
    <div className="card flex flex-col items-center gap-3 border-dashed px-6 py-10 text-center">
      <span aria-hidden className="animate-float text-5xl">{icon}</span>
      <p className="text-lg font-extrabold text-slate-700">{title}</p>
      {children && <div className="max-w-md space-y-3 text-slate-500">{children}</div>}
    </div>
  );
}

/** Inline message box. */
export function Notice({
  tone = "info",
  icon,
  children,
  className = "",
}: {
  tone?: "info" | "warning" | "error" | "success";
  icon?: string;
  children: ReactNode;
  className?: string;
}) {
  const tones = {
    info: "border-brand-200 bg-brand-50 text-brand-900",
    warning: "border-amber-200 bg-amber-50 text-amber-900",
    error: "border-rose-200 bg-rose-50 text-rose-800",
    success: "border-emerald-200 bg-emerald-50 text-emerald-900",
  };
  const icons = { info: "💡", warning: "⚠️", error: "😬", success: "🎉" };
  return (
    <div role={tone === "error" ? "alert" : undefined} className={`flex gap-3 rounded-2xl border-2 px-4 py-3 text-sm font-semibold ${tones[tone]} ${className}`}>
      <span aria-hidden className="text-lg leading-5">{icon ?? icons[tone]}</span>
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}
