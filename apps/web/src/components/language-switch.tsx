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
    <Link href={href} className="text-sm text-slate-500 hover:text-slate-900" hrefLang={target}>
      {label}
    </Link>
  );
}

export function LanguageSwitch({ label }: { label: string }) {
  return (
    <Suspense fallback={<span className="text-sm text-slate-400">{label}</span>}>
      <Switch label={label} />
    </Suspense>
  );
}
