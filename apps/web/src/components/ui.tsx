import type { ComponentProps, ReactNode } from "react";
import { CircleAlert, CircleCheck, Info, Sparkles, Star, TriangleAlert, type LucideIcon } from "lucide-react";

/** Building blocks of the zaposli-me look. Server-safe: no hooks (animated pieces live in fx.tsx). */

export type Icon = LucideIcon;

/** Marks anything the AI produces or does. */
export function AiBadge({ label = "AI", className = "" }: { label?: string; className?: string }) {
  return (
    <span className={`chip tone-ai ${className}`}>
      <Sparkles aria-hidden />
      {label}
    </span>
  );
}

const TILE_COLORS = {
  brand: "bg-brand-500/10 text-brand-300 ring-brand-400/20",
  violet: "bg-violet-500/10 text-violet-300 ring-violet-400/20",
  amber: "bg-amber-500/10 text-amber-300 ring-amber-400/20",
  emerald: "bg-emerald-500/10 text-emerald-300 ring-emerald-400/20",
  rose: "bg-rose-500/10 text-rose-300 ring-rose-400/20",
  slate: "bg-white/[0.04] text-fg-muted ring-line",
  sky: "bg-sky-500/10 text-sky-300 ring-sky-400/20",
  orange: "bg-orange-500/10 text-orange-300 ring-orange-400/20",
} as const;
export type TileColor = keyof typeof TILE_COLORS;

/** An icon in a small tinted square. */
export function IconTile({
  icon: IconComponent,
  color = "brand",
  size = "md",
  className = "",
}: {
  icon: Icon;
  color?: TileColor;
  size?: "sm" | "md" | "lg";
  className?: string;
}) {
  const sizes = { sm: "size-8 rounded-md [&>svg]:size-4", md: "size-10 rounded-lg [&>svg]:size-5", lg: "size-12 rounded-xl [&>svg]:size-6" };
  return (
    <span aria-hidden className={`inline-flex shrink-0 items-center justify-center ring-1 ring-inset ${TILE_COLORS[color]} ${sizes[size]} ${className}`}>
      <IconComponent strokeWidth={1.75} />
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
  icon: Icon;
  color?: TileColor;
  title: ReactNode;
  subtitle?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <header className="flex flex-wrap items-start gap-4">
      <IconTile icon={icon} color={color} size="md" />
      <div className="min-w-0 flex-1 space-y-1">
        <h1 className="page-title">{title}</h1>
        {subtitle && <p className="max-w-2xl text-fg-muted">{subtitle}</p>}
      </div>
      {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
    </header>
  );
}

const BAR_FILLS = {
  brand: "bg-brand-500",
  ai: "bg-violet-400",
  success: "bg-emerald-400",
  warning: "bg-amber-400",
  danger: "bg-rose-400",
} as const;
export type BarColor = keyof typeof BAR_FILLS;

/** Thin rounded progress bar. value: 0..1 */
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
  const heights = { sm: "h-1", md: "h-1.5", lg: "h-2" };
  return (
    <div
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={pct}
      aria-label={label}
      className={`relative w-full overflow-hidden rounded-full bg-white/[0.08] ${heights[size]} ${className}`}
    >
      <div className={`h-full rounded-full transition-[width] duration-500 ease-out ${BAR_FILLS[color]}`} style={{ width: `${pct}%` }} />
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
  great: { text: "text-emerald-400", ring: "stroke-emerald-400", chip: "tone-success", bar: "success" },
  good: { text: "text-brand-400", ring: "stroke-brand-400", chip: "tone-brand", bar: "brand" },
  fair: { text: "text-amber-400", ring: "stroke-amber-400", chip: "tone-warning", bar: "warning" },
  low: { text: "text-rose-400", ring: "stroke-rose-400", chip: "tone-danger", bar: "danger" },
} as const;

/** 1-5 stars with partial fill, e.g. 3.6 */
export function Stars({ value, max = 5, size = "md" }: { value: number; max?: number; size?: "sm" | "md" | "lg" }) {
  const sizes = { sm: "size-3.5", md: "size-5", lg: "size-7" };
  return (
    <span className="inline-flex gap-0.5" aria-hidden>
      {Array.from({ length: max }, (_, i) => {
        const fill = Math.min(1, Math.max(0, value - i));
        return (
          <span key={i} className={`relative inline-block ${sizes[size]}`}>
            <Star className="absolute inset-0 size-full fill-white/10 text-white/10" strokeWidth={1.5} />
            <span className="absolute inset-0 overflow-hidden" style={{ width: `${fill * 100}%` }}>
              <Star className={`${sizes[size]} fill-amber-400 text-amber-400`} strokeWidth={1.5} />
            </span>
          </span>
        );
      })}
    </span>
  );
}

/** Empty state with a way forward. */
export function EmptyState({ icon, title, children }: { icon: Icon; title: ReactNode; children?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-line-strong px-6 py-12 text-center">
      <IconTile icon={icon} color="slate" size="lg" />
      <p className="text-base font-semibold text-fg">{title}</p>
      {children && <div className="max-w-md space-y-3 text-sm text-fg-muted">{children}</div>}
    </div>
  );
}

const NOTICE_TONES = {
  info: { box: "border-brand-400/25 bg-brand-500/[0.07] text-brand-100", icon: Info, iconClass: "text-brand-400" },
  warning: { box: "border-amber-400/25 bg-amber-500/[0.07] text-amber-100", icon: TriangleAlert, iconClass: "text-amber-400" },
  error: { box: "border-rose-400/30 bg-rose-500/[0.08] text-rose-100", icon: CircleAlert, iconClass: "text-rose-400" },
  success: { box: "border-emerald-400/25 bg-emerald-500/[0.07] text-emerald-100", icon: CircleCheck, iconClass: "text-emerald-400" },
} as const;

/** A checkbox drawn as a chip, for choosing any number of options side by side. */
export function CheckChip({ label, ...input }: { label: ReactNode } & Omit<ComponentProps<"input">, "type" | "className">) {
  return (
    <label className="flex min-h-10 cursor-pointer items-center gap-2.5 rounded-lg border border-line px-3 py-2 text-sm text-fg-muted transition-colors hover:border-line-strong hover:text-fg has-[:checked]:border-brand-400/40 has-[:checked]:bg-brand-500/[0.08] has-[:checked]:text-fg has-[:disabled]:pointer-events-none has-[:disabled]:opacity-60 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-brand-400">
      <input type="checkbox" className="check" {...input} />
      {label}
    </label>
  );
}

/** Inline message box. */
export function Notice({
  tone = "info",
  icon,
  children,
  className = "",
}: {
  tone?: keyof typeof NOTICE_TONES;
  icon?: Icon;
  children: ReactNode;
  className?: string;
}) {
  const style = NOTICE_TONES[tone];
  const IconComponent = icon ?? style.icon;
  return (
    <div role={tone === "error" ? "alert" : undefined} className={`flex gap-3 rounded-lg border px-4 py-3 text-sm ${style.box} ${className}`}>
      <IconComponent aria-hidden className={`mt-0.5 size-4 shrink-0 ${style.iconClass}`} />
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}
