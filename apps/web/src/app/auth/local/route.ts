import { NextResponse, type NextRequest } from "next/server";
import { localSignInEnabled, safeRedirectPath } from "@/lib/auth-providers";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

const LOCAL_USER = "me@rezime.local";

/**
 * One-click sign-in for a self-hosted install (see localSignInEnabled; 404 otherwise). The account is
 * created on first use and administers the install (approving companies). The magic link is generated
 * with the admin API, so no email is sent and the email provider can stay disabled.
 */
export async function POST(request: NextRequest) {
  if (!localSignInEnabled()) return new NextResponse(null, { status: 404 });

  const form = await request.formData();
  const next = safeRedirectPath(form.get("next")?.toString(), "/sr");
  const name = form.get("name")?.toString().trim().slice(0, 80) || null;
  // Other local accounts, e.g. a throwaway one to try account deletion
  const requested = form.get("email")?.toString() ?? "";
  const email = /^[a-z0-9-]{1,40}@rezime\.local$/.test(requested) ? requested : LOCAL_USER;
  const admin = createAdminClient();

  const created = await admin.auth.admin.createUser({ email, email_confirm: true, user_metadata: name ? { full_name: name } : {} });
  if (created.error && created.error.code !== "email_exists") throw created.error;

  const link = await admin.auth.admin.generateLink({ type: "magiclink", email });
  if (link.error) throw link.error;
  const userId = link.data.user.id;
  await admin.from("profiles").update({ is_admin: true, ...(name ? { full_name: name } : {}) }).eq("id", userId);
  if (name) await admin.auth.admin.updateUserById(userId, { user_metadata: { full_name: name } });

  const supabase = await createClient();
  const { error } = await supabase.auth.verifyOtp({ type: "magiclink", token_hash: link.data.properties.hashed_token });
  if (error) throw error;

  return NextResponse.redirect(new URL(next, request.nextUrl.origin), { status: 303 });
}
