"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense, useEffect, useState, type ReactNode } from "react";

export type NavItem = { href: string; label: string; icon: string; exact?: boolean };
type NavProps = {
  items: NavItem[];
  /** On phones, items after the first `tabs` go into the "more" sheet */
  tabs: number;
  moreLabel: string;
  closeLabel: string;
  /** Extra controls (the language switch) at the bottom of the sidebar and the phone sheet */
  footer?: ReactNode;
};

/**
 * Sidebar with big icon links on wide screens; a bottom tab bar plus a "more" sheet on phones.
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

function Nav({ items, tabs, moreLabel, closeLabel, footer, pathname }: NavProps & { pathname: string | null }) {
  const [sheetOpen, setSheetOpen] = useState(false);
  const [lastPath, setLastPath] = useState(pathname);
  if (pathname !== lastPath) {
    setLastPath(pathname);
    setSheetOpen(false);
  }

  useEffect(() => {
    if (!sheetOpen) return;
    const close = (event: KeyboardEvent) => event.key === "Escape" && setSheetOpen(false);
    document.addEventListener("keydown", close);
    return () => document.removeEventListener("keydown", close);
  }, [sheetOpen]);

  const active = (item: NavItem) =>
    pathname !== null && (pathname === item.href || (!item.exact && pathname.startsWith(`${item.href}/`)));
  const tabItems = items.slice(0, tabs);
  const sheetItems = items.slice(tabs);
  const sheetActive = sheetItems.some(active);

  return (
    <>
      {/* Wide screens: sidebar */}
      <nav className="hidden flex-1 flex-col gap-1.5 lg:flex">
        {items.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active(item) ? "page" : undefined}
            className={`group flex items-center gap-3 rounded-2xl border-2 px-3 py-2 text-sm font-extrabold uppercase tracking-wide transition-colors ${
              active(item)
                ? "border-brand-300 bg-brand-50 text-brand-700"
                : "border-transparent text-slate-500 hover:bg-slate-100 hover:text-slate-700"
            }`}
          >
            <span aria-hidden className="text-2xl transition-transform group-hover:scale-110">{item.icon}</span>
            {item.label}
          </Link>
        ))}
        {footer && <div className="mt-auto px-3 pt-4">{footer}</div>}
      </nav>

      {/* Phones: bottom tab bar */}
      <nav className="fixed inset-x-0 bottom-0 z-30 border-t-2 border-slate-200 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden">
        <div className="mx-auto flex max-w-lg justify-between px-2">
          {tabItems.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active(item) ? "page" : undefined}
              className={`flex min-w-0 flex-1 flex-col items-center gap-0.5 rounded-2xl py-2 text-[10px] font-extrabold uppercase tracking-wide ${
                active(item) ? "text-brand-700" : "text-slate-400"
              }`}
            >
              <span
                aria-hidden
                className={`flex size-10 items-center justify-center rounded-2xl text-2xl transition-all ${
                  active(item) ? "scale-110 bg-brand-50 ring-2 ring-brand-300" : ""
                }`}
              >
                {item.icon}
              </span>
              <span className="max-w-full truncate">{item.label}</span>
            </Link>
          ))}
          {sheetItems.length > 0 && (
            <button
              type="button"
              aria-expanded={sheetOpen}
              aria-controls="more-sheet"
              onClick={() => setSheetOpen(!sheetOpen)}
              className={`flex min-w-0 flex-1 flex-col items-center gap-0.5 rounded-2xl py-2 text-[10px] font-extrabold uppercase tracking-wide ${
                sheetActive || sheetOpen ? "text-brand-700" : "text-slate-400"
              }`}
            >
              <span
                aria-hidden
                className={`flex size-10 items-center justify-center rounded-2xl text-2xl ${sheetActive ? "bg-brand-50 ring-2 ring-brand-300" : ""}`}
              >
                ☰
              </span>
              {moreLabel}
            </button>
          )}
        </div>
      </nav>
      {sheetOpen && (
        <div className="fixed inset-0 z-40 lg:hidden" role="dialog" aria-modal="true" aria-label={moreLabel}>
          <button type="button" aria-label={closeLabel} onClick={() => setSheetOpen(false)} className="absolute inset-0 bg-slate-900/30" />
          <div id="more-sheet" className="absolute inset-x-0 bottom-0 animate-rise space-y-2 rounded-t-3xl border-t-2 border-slate-200 bg-white p-4 pb-[calc(1.5rem+env(safe-area-inset-bottom))]">
            <div aria-hidden className="mx-auto mb-3 h-1.5 w-12 rounded-full bg-slate-200" />
            {sheetItems.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active(item) ? "page" : undefined}
                className={`flex items-center gap-3 rounded-2xl border-2 px-4 py-3 font-extrabold uppercase tracking-wide ${
                  active(item) ? "border-brand-300 bg-brand-50 text-brand-700" : "border-slate-200 text-slate-600"
                }`}
              >
                <span aria-hidden className="text-2xl">{item.icon}</span>
                {item.label}
              </Link>
            ))}
            {footer && <div className="px-1 pt-2">{footer}</div>}
          </div>
        </div>
      )}
    </>
  );
}
