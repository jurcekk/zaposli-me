import type { Metadata } from "next";
import { getLocale } from "@/i18n";
import { LegalPage } from "@/components/legal-page";
import { termsOfUse } from "@/lib/legal/content";

export async function generateMetadata(): Promise<Metadata> {
  return { title: termsOfUse(await getLocale()).title };
}

export default async function Page() {
  return <LegalPage document={termsOfUse(await getLocale())} />;
}
