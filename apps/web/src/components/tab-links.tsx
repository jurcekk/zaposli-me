"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense } from "react";

type Tab = { href: string; label: string; exact?: boolean };

/** Underlined tabs for a section's sub-pages, with the current one marked. */
export function TabLinks({ tabs, label }: { tabs: Tab[]; label: string }) {
  return (
    <Suspense fallback={<Tabs tabs={tabs} label={label} pathname={null} />}>
      <TabsWithPath tabs={tabs} label={label} />
    </Suspense>
  );
}

function TabsWithPath(props: { tabs: Tab[]; label: string }) {
  return <Tabs {...props} pathname={usePathname()} />;
}

function Tabs({ tabs, label, pathname }: { tabs: Tab[]; label: string; pathname: string | null }) {
  return (
    <nav aria-label={label} className="flex gap-1 border-b border-line">
      {tabs.map((tab) => {
        const active = pathname !== null && (pathname === tab.href || (!tab.exact && pathname.startsWith(`${tab.href}/`)));
        return (
          <Link
            key={tab.href}
            href={tab.href}
            aria-current={active ? "page" : undefined}
            className={`-mb-px border-b-2 px-3 py-2.5 text-sm font-medium transition-colors ${
              active ? "border-brand-400 text-fg" : "border-transparent text-fg-muted hover:border-line-strong hover:text-fg"
            }`}
          >
            {tab.label}
          </Link>
        );
      })}
    </nav>
  );
}
