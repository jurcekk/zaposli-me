"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { COMPANY_STATUSES } from "@/lib/crawler";
import { companySlug } from "@/lib/slug";
import { createAdminClient } from "@/lib/supabase/admin";

// Every action checks for the local user: Server Actions are endpoints of their own.

const optionalUrl = z
  .string()
  .trim()
  .transform((value) => (value && !/^https?:\/\//i.test(value) ? `https://${value}` : value))
  .pipe(z.union([z.literal(""), z.url({ protocol: /^https?$/ })]))
  .transform((value) => value || null);

const statusSchema = z.object({ id: z.uuid(), status: z.enum(COMPANY_STATUSES) });

export async function setCompanyStatus(formData: FormData) {
  await requireUser();
  const { id, status } = statusSchema.parse(Object.fromEntries(formData));
  const { error } = await createAdminClient().from("companies").update({ status }).eq("id", id);
  if (error) throw new Error(`Failed to update company status: ${error.message}`);
  refresh();
}

const linksSchema = z.object({ id: z.uuid(), website: optionalUrl, careers_url: optionalUrl });

export async function updateCompanyLinks(formData: FormData) {
  await requireUser();
  const { id, website, careers_url } = linksSchema.parse(Object.fromEntries(formData));
  const supabase = createAdminClient();
  const { data: current, error: readError } = await supabase
    .from("companies")
    .select("careers_url")
    .eq("id", id)
    .single();
  if (readError) throw new Error(`Failed to load company: ${readError.message}`);

  const careersChanged = careers_url !== current.careers_url;
  const { error } = await supabase
    .from("companies")
    .update({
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
    })
    .eq("id", id);
  if (error) throw new Error(`Failed to update company links: ${error.message}`);
  refresh();
}

const newCompanySchema = z.object({
  name: z.string().trim().min(2).max(120),
  website: optionalUrl,
  careers_url: optionalUrl,
});

export async function addCompany(formData: FormData) {
  await requireUser();
  const { name, website, careers_url } = newCompanySchema.parse(Object.fromEntries(formData));
  const supabase = createAdminClient();
  const slug = companySlug(name);
  const { data: existing } = await supabase.from("companies").select("id").eq("slug", slug).maybeSingle();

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
  const { error } = existing
    ? await supabase.from("companies").update(fields).eq("id", existing.id)
    : await supabase.from("companies").insert({ name, slug, source: "manual", ...fields });
  if (error) throw new Error(`Failed to save company: ${error.message}`);
  refresh();
}
