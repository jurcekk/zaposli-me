"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense, useEffect, useRef, useState, type ReactNode } from "react";
import { Briefcase, ClipboardList, FileText, House, Menu, Radar, ScanSearch, Settings, Target, X, type LucideIcon } from "lucide-react";

/** Icons by key: the layout is a server component, so it names icons instead of passing components. */
const ICONS = {
  home: House,
  cv: FileText,
  matches: Target,
  jobs: Briefcase,
  tracker: ClipboardList,
  ats: ScanSearch,
  crawler: Radar,
  settings: Settings,
} satisfies Record<string, LucideIcon>;

export type NavItem = {
  href: string;
  label: string;
  icon: keyof typeof ICONS;
  exact?: boolean;
  /** Secondary items sit on the right of the top bar, as icons until there is room for their labels */
  secondary?: boolean;
};
type NavProps = {
  items: NavItem[];
  label: string;
  menuLabel: string;
  closeLabel: string;
  /** Extra controls (the language switch) at the right of the top bar and in the phone menu */
  footer?: ReactNode;
};

/**
 * Top bar navigation on wide screens; a menu button with a drop-down panel on phones and tablets.
 * The current path (for highlighting) is request data, so that part streams in behind Suspense;
 * until then the same nav renders without a highlighted item.
 */
export function MainNav(props: NavProps) {
  return (
    <Suspense fallback={<Nav {...props} pathname={null} />}>
      <NavWithPath {...props} />
    </Suspense>
  );
}

function NavWithPath(props: NavProps) {
  return <Nav {...props} pathname={usePathname()} />;
}

function Nav({ items, label, menuLabel, closeLabel, footer, pathname }: NavProps & { pathname: string | null }) {
  const [open, setOpen] = useState(false);
  const [lastPath, setLastPath] = useState(pathname);
  const button = useRef<HTMLButtonElement>(null);
  if (pathname !== lastPath) {
    setLastPath(pathname);
    setOpen(false);
  }

  useEffect(() => {
    if (!open) return;
    const close = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setOpen(false);
      button.current?.focus();
    };
    document.addEventListener("keydown", close);
    return () => document.removeEventListener("keydown", close);
  }, [open]);

  const active = (item: NavItem) =>
    pathname !== null && (pathname === item.href || (!item.exact && pathname.startsWith(`${item.href}/`)));
  const primary = items.filter((item) => !item.secondary);
  const secondary = items.filter((item) => item.secondary);

  return (
    <>
      {/* Wide screens: links in the top bar */}
      <nav aria-label={label} className="hidden min-w-0 flex-1 items-center gap-1 lg:flex">
        {primary.map((item) => (
          <TopLink key={item.href} item={item} active={active(item)} />
        ))}
        <span className="flex-1" />
        {secondary.map((item) => (
          <TopLink key={item.href} item={item} active={active(item)} compact />
        ))}
        {footer && <span className="ml-1 border-l border-line pl-2">{footer}</span>}
      </nav>

      {/* Phones and tablets: menu button and a panel under the bar */}
      <div className="ml-auto flex items-center lg:hidden">
        <button
          ref={button}
          type="button"
          aria-expanded={open}
          aria-controls="main-menu"
          onClick={() => setOpen(!open)}
          className="inline-flex size-10 cursor-pointer items-center justify-center rounded-lg text-fg-muted transition-colors hover:bg-white/5 hover:text-fg focus-visible:outline-2 focus-visible:outline-brand-400"
        >
          {open ? <X aria-hidden className="size-5" /> : <Menu aria-hidden className="size-5" />}
          <span className="sr-only">{open ? closeLabel : menuLabel}</span>
        </button>
      </div>
      {/* Absolute, not fixed: the header's backdrop blur makes it the containing block for fixed children */}
      {open && (
        <div className="absolute inset-x-0 top-full z-40 h-[calc(100dvh-3.5rem)] lg:hidden">
          <button
            type="button"
            tabIndex={-1}
            aria-label={closeLabel}
            onClick={() => setOpen(false)}
            className="absolute inset-0 animate-fade cursor-default bg-black/55"
          />
          <nav
            id="main-menu"
            aria-label={label}
            className="relative max-h-full animate-rise overflow-y-auto border-b border-line bg-surface px-4 pb-4 pt-2 shadow-2xl shadow-black/50"
          >
            <ul className="mx-auto grid grid-cols-1 max-w-2xl gap-1 sm:grid-cols-2">
              {items.map((item) => {
                const Icon = ICONS[item.icon];
                const current = active(item);
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      aria-current={current ? "page" : undefined}
                      className={`flex min-h-11 items-center gap-3 rounded-lg px-3 text-[0.9375rem] font-medium transition-colors ${
                        current ? "bg-white/[0.06] text-fg" : "text-fg-muted hover:bg-white/[0.04] hover:text-fg"
                      }`}
                    >
                      <Icon aria-hidden strokeWidth={1.75} className={`size-[1.125rem] ${current ? "text-brand-400" : ""}`} />
                      {item.label}
                    </Link>
                  </li>
                );
              })}
            </ul>
            {footer && <div className="mx-auto mt-2 max-w-2xl border-t border-line pt-3">{footer}</div>}
          </nav>
        </div>
      )}
    </>
  );
}

function TopLink({ item, active, compact = false }: { item: NavItem; active: boolean; compact?: boolean }) {
  const Icon = ICONS[item.icon];
  return (
    <Link
      href={item.href}
      aria-current={active ? "page" : undefined}
      title={compact ? item.label : undefined}
      className={`relative flex h-9 shrink-0 items-center gap-2 rounded-md px-2.5 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-brand-400 ${
        active ? "bg-white/[0.06] text-fg" : "text-fg-muted hover:bg-white/[0.04] hover:text-fg"
      }`}
    >
      <Icon aria-hidden strokeWidth={1.75} className={`size-4 ${active ? "text-brand-400" : ""}`} />
      <span className={compact ? "sr-only xl:not-sr-only" : ""}>{item.label}</span>
      {active && <span aria-hidden className="absolute inset-x-2.5 -bottom-[11px] h-0.5 rounded-full bg-brand-400" />}
    </Link>
  );
}
