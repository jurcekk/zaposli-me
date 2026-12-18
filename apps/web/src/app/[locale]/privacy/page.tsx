import type { Metadata } from "next";
import { getLocale } from "@/i18n";
import { LegalPage } from "@/components/legal-page";
import { privacyPolicy } from "@/lib/legal/content";

export async function generateMetadata(): Promise<Metadata> {
  return { title: privacyPolicy(await getLocale()).title };
}

export default async function Page() {
  return <LegalPage document={privacyPolicy(await getLocale())} />;
}
