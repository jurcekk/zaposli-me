import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { getDictionary, getLocale, type Dictionary } from "@/i18n";
import type { Locale } from "@/i18n/config";
import { verifyUnsubscribe } from "@/lib/email/links";

export async function generateMetadata(): Promise<Metadata> {
  const dict = await getDictionary();
  return { title: dict.unsubscribe.title, robots: { index: false } };
}

/** Confirm page for the digest's unsubscribe link (works without signing in). */
export default async function UnsubscribePage({ searchParams }: PageProps<"/[locale]/unsubscribe">) {
  const locale = await getLocale();
  const dict = await getDictionary(locale);
  return (
    <div className="mx-auto max-w-lg px-4 py-16">
      <div className="space-y-4 rounded-lg border border-slate-200 bg-white p-6">
        <h1 className="text-xl font-bold">{dict.unsubscribe.title}</h1>
        <Suspense fallback={<p className="text-sm text-slate-500">{dict.common.loading}</p>}>
          <Unsubscribe searchParams={searchParams} locale={locale} dict={dict} />
        </Suspense>
      </div>
    </div>
  );
}

async function Unsubscribe({
  searchParams,
  locale,
  dict,
}: {
  searchParams: PageProps<"/[locale]/unsubscribe">["searchParams"];
  locale: Locale;
  dict: Dictionary;
}) {
  const params = await searchParams;
  const text = dict.unsubscribe;
  if (params.done) {
    return (
      <div className="space-y-2 text-sm text-slate-700">
        <p role="status">{text.done}</p>
        <p>
          {text.resubscribe}{" "}
          <Link href={`/${locale}/settings`} className="text-indigo-700 hover:underline">
            {dict.nav.settings}
          </Link>
        </p>
      </div>
    );
  }
  const userId = typeof params.u === "string" ? params.u : "";
  const signature = typeof params.s === "string" ? params.s : "";
  if (!/^[0-9a-f-]{36}$/.test(userId) || !verifyUnsubscribe(userId, signature)) {
    return <p className="text-sm text-red-700">{text.invalid}</p>;
  }
  const action = `/api/email/unsubscribe?${new URLSearchParams({ u: userId, s: signature })}`;
  return (
    <form method="post" action={action} className="space-y-4">
      <p className="text-sm text-slate-700">{text.confirm}</p>
      <input type="hidden" name="locale" value={locale} />
      <button type="submit" className="rounded-md bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-500">
        {text.button}
      </button>
    </form>
  );
}
