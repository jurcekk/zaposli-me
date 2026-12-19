"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { Globe } from "lucide-react";

const CLASS =
  "inline-flex h-9 items-center gap-2 rounded-md px-2.5 text-sm font-medium text-fg-muted transition-colors hover:bg-white/[0.04] hover:text-fg focus-visible:outline-2 focus-visible:outline-brand-400";

function Switch({ label }: { label: string }) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [, current, ...rest] = pathname.split("/");
  const target = current === "en" ? "sr" : "en";
  const query = searchParams.toString();
  const href = `/${[target, ...rest].join("/")}${query ? `?${query}` : ""}`;
  return (
    <Link href={href} hrefLang={target} className={CLASS}>
      <Globe aria-hidden strokeWidth={1.75} className="size-4" />
      {label}
    </Link>
  );
}

export function LanguageSwitch({ label }: { label: string }) {
  return (
    <Suspense
      fallback={
        <span className={CLASS}>
          <Globe aria-hidden strokeWidth={1.75} className="size-4" />
          {label}
        </span>
      }
    >
      <Switch label={label} />
    </Suspense>
  );
}
