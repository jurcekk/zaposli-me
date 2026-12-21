"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { COMPANY_STATUSES } from "@/lib/crawler";
import { getDb } from "@/lib/db";
import { companySlug } from "@/lib/slug";

const optionalUrl = z
  .string()
  .trim()
  .transform((value) => (value && !/^https?:\/\//i.test(value) ? `https://${value}` : value))
  .pipe(z.union([z.literal(""), z.url({ protocol: /^https?$/ })]))
  .transform((value) => value || null);

export type CompanyError = "name" | "url" | "failed";
type Result = { error: CompanyError } | { ok: true };

/** Which field a form was refused for. */
function refusal(error: z.ZodError): { error: CompanyError } {
  const field = error.issues[0]?.path[0];
  return { error: field === "name" ? "name" : field === "website" || field === "careers_url" ? "url" : "failed" };
}

const statusSchema = z.object({ id: z.uuid(), status: z.enum(COMPANY_STATUSES) });

export async function setCompanyStatus(formData: FormData) {
  const { id, status } = statusSchema.parse(Object.fromEntries(formData));
  (await getDb()).update("companies", { status }, "id = ?", id);
  refresh();
}

const linksSchema = z.object({ id: z.uuid(), website: optionalUrl, careers_url: optionalUrl });

export async function updateCompanyLinks(formData: FormData): Promise<Result> {
  const parsed = linksSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return refusal(parsed.error);
  const { id, website, careers_url } = parsed.data;
  const db = await getDb();
  const current = db.get<{ careers_url: string | null }>("select careers_url from companies where id = ?", id);
  if (!current) return { error: "failed" };

  const careersChanged = careers_url !== current.careers_url;
  db.update(
    "companies",
    {
      website,
      careers_url,
      // A hand-set careers page is never replaced by the crawler; a cleared one is searched for again
      ...(careersChanged && {
        careers_url_source: careers_url ? "manual" : null,
        careers_hash: null,
        careers_checked_at: null,
        careers_error: null,
        careers_searched_at: null,
      }),
    },
    "id = ?",
    id,
  );
  refresh();
  return { ok: true };
}

const newCompanySchema = z.object({
  name: z.string().trim().min(2).max(120),
  website: optionalUrl,
  careers_url: optionalUrl,
});

export async function addCompany(formData: FormData): Promise<Result> {
  const parsed = newCompanySchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return refusal(parsed.error);
  const { name, website, careers_url } = parsed.data;
  const db = await getDb();
  const slug = companySlug(name);
  const existing = db.get<{ id: string }>("select id from companies where slug = ?", slug);

  const fields = {
    status: "approved" as const,
    ...(website && { website }),
    ...(careers_url && {
      careers_url,
      careers_url_source: "manual",
      careers_hash: null,
      careers_checked_at: null,
      careers_error: null,
    }),
  };
  // The crawler may already know the company (same slug): approve and update that row instead
  if (existing) db.update("companies", fields, "id = ?", existing.id);
  else db.insert("companies", { name, slug, source: "manual", ...fields });
  refresh();
  return { ok: true };
}
