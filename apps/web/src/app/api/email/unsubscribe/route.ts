import { isLocale } from "@/i18n/config";
import { verifyUnsubscribe } from "@/lib/email/links";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * POST /api/email/unsubscribe?u=<user id>&s=<signature>: turns the digest off. Called by mail clients
 * (RFC 8058 one-click, from the List-Unsubscribe header) and by the confirm button on /[locale]/unsubscribe.
 */
export async function POST(request: Request) {
  const params = new URL(request.url).searchParams;
  const userId = params.get("u") ?? "";
  const signature = params.get("s") ?? "";
  if (!/^[0-9a-f-]{36}$/.test(userId) || !verifyUnsubscribe(userId, signature)) {
    return new Response("Invalid unsubscribe link", { status: 400 });
  }
  const { error } = await createAdminClient()
    .from("email_prefs")
    .update({ digest: "off", updated_at: new Date().toISOString() })
    .eq("user_id", userId);
  if (error) {
    console.error("Unsubscribe failed", error);
    return new Response("Unsubscribe failed", { status: 500 });
  }

  // From our page: back to it with a confirmation. From a mail client: a plain OK.
  const form = request.headers.get("content-type")?.includes("form") ? await request.formData() : null;
  const locale = form?.get("locale");
  if (typeof locale === "string" && isLocale(locale)) {
    return Response.redirect(new URL(`/${locale}/unsubscribe?done=1`, request.url), 303);
  }
  return new Response("Unsubscribed", { status: 200 });
}
