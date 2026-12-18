"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense, useEffect, useRef, useState, type ReactNode } from "react";

type NavItem = { href: string; label: string };
type NavProps = {
  items: NavItem[];
  more: NavItem[];
  moreLabel: string;
  menuLabel: string;
  /** Extra controls shown at the bottom of the phone menu (e.g. the language switch) */
  children?: ReactNode;
};

/**
 * Header navigation: links plus a "tools" dropdown on wide screens, one menu panel on phones.
 * The current path (for highlighting and closing menus) is request data, so that part streams in
 * behind Suspense; until then the same nav renders without a highlighted item.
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

function Nav({ items, more, moreLabel, menuLabel, children, pathname }: NavProps & { pathname: string | null }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const moreRef = useRef<HTMLDivElement>(null);
  const [lastPath, setLastPath] = useState(pathname);

  // Close menus after navigating
  if (pathname !== lastPath) {
    setLastPath(pathname);
    setMenuOpen(false);
    setMoreOpen(false);
  }

  useEffect(() => {
    if (!moreOpen) return;
    const close = (event: MouseEvent | KeyboardEvent) => {
      if (event instanceof KeyboardEvent ? event.key === "Escape" : !moreRef.current?.contains(event.target as Node)) setMoreOpen(false);
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", close);
    };
  }, [moreOpen]);

  const active = (href: string) => pathname !== null && (pathname === href || pathname.startsWith(`${href}/`));
  const link = (item: NavItem, className: string) => (
    <Link key={item.href} href={item.href} aria-current={active(item.href) ? "page" : undefined} className={`${className} ${active(item.href) ? "text-indigo-700" : ""}`}>
      {item.label}
    </Link>
  );

  return (
    <>
      <nav className="hidden flex-1 items-center gap-4 text-sm font-medium text-slate-600 md:flex">
        {items.map((item) => link(item, "whitespace-nowrap hover:text-slate-900"))}
        <div ref={moreRef} className="relative">
          <button
            type="button"
            aria-expanded={moreOpen}
            aria-haspopup="true"
            onClick={() => setMoreOpen(!moreOpen)}
            className={`flex items-center gap-1 whitespace-nowrap hover:text-slate-900 ${more.some((item) => active(item.href)) ? "text-indigo-700" : ""}`}
          >
            {moreLabel}
            <span aria-hidden className="text-xs">▾</span>
          </button>
          {moreOpen && (
            <div className="absolute left-0 top-full z-20 mt-2 w-48 rounded-md border border-slate-200 bg-white py-1 shadow-lg">
              {more.map((item) => link(item, "block px-3 py-2 hover:bg-slate-50 hover:text-slate-900"))}
            </div>
          )}
        </div>
      </nav>
      <div className="flex-1 md:hidden" />
      <button
        type="button"
        aria-expanded={menuOpen}
        aria-controls="mobile-menu"
        onClick={() => setMenuOpen(!menuOpen)}
        className="order-last rounded-md p-2 text-slate-700 hover:bg-slate-100 md:hidden"
      >
        <span className="sr-only">{menuLabel}</span>
        <svg aria-hidden viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round">
          {menuOpen ? <path d="M6 6l12 12M18 6L6 18" /> : <path d="M4 7h16M4 12h16M4 17h16" />}
        </svg>
      </button>
      {menuOpen && (
        <nav id="mobile-menu" className="absolute inset-x-0 top-full z-20 border-b border-slate-200 bg-white px-4 py-2 shadow-md md:hidden">
          {[...items, ...more].map((item) => link(item, "block border-b border-slate-100 py-3 text-base font-medium text-slate-700"))}
          {children && <div className="py-3 text-base">{children}</div>}
        </nav>
      )}
    </>
  );
}
