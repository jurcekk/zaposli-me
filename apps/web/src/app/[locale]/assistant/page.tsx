import type { Metadata } from "next";
import { Suspense } from "react";
import { getDictionary, getLocale } from "@/i18n";
import { AssistantShell } from "./shell";

export async function generateMetadata(): Promise<Metadata> {
  const dict = await getDictionary();
  return { title: dict.assistant.title, robots: { index: false } };
}

export default async function AssistantPage() {
  const locale = await getLocale();
  const dict = await getDictionary(locale);
  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-8">
      <header className="space-y-1">
        <h1 className="text-2xl font-bold">{dict.assistant.title}</h1>
        <p className="text-slate-600">{dict.assistant.subtitle}</p>
      </header>
      <Suspense fallback={<p className="text-sm text-slate-500">{dict.common.loading}</p>}>
        <AssistantShell locale={locale} dict={dict} threadId={null} />
      </Suspense>
    </div>
  );
}
