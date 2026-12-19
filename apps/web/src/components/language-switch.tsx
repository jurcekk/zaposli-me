"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { Suspense } from "react";

function Switch({ label }: { label: string }) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [, current, ...rest] = pathname.split("/");
  const target = current === "en" ? "sr" : "en";
  const query = searchParams.toString();
  const href = `/${[target, ...rest].join("/")}${query ? `?${query}` : ""}`;
  return (
    <Link
      href={href}
      hrefLang={target}
      className="inline-flex items-center gap-2 rounded-xl px-2 py-1.5 text-sm font-bold text-slate-500 hover:bg-slate-100 hover:text-slate-700"
    >
      <span aria-hidden>🌐</span>
      {label}
    </Link>
  );
}

export function LanguageSwitch({ label }: { label: string }) {
  return (
    <Suspense fallback={<span className="px-2 py-1.5 text-sm font-bold text-slate-400">🌐 {label}</span>}>
      <Switch label={label} />
    </Suspense>
  );
}
