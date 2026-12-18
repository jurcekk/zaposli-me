import { NextResponse, type NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { devLoginEnabled, safeRedirectPath } from "@/lib/auth-providers";

const DEV_USER = { email: "dev@rezime.local", fullName: "Dev User" };

/**
 * Local development sign-in, for testing signed-in features without OAuth credentials.
 * Returns 404 unless running under `next dev` against a local Supabase (see devLoginEnabled).
 * Works with the email provider disabled because the link is generated with the admin API.
 */
export async function POST(request: NextRequest) {
  if (!devLoginEnabled()) return new NextResponse(null, { status: 404 });

  const form = await request.formData();
  const next = safeRedirectPath(form.get("next")?.toString(), "/sr");
  const admin = createAdminClient();

  const created = await admin.auth.admin.createUser({
    email: DEV_USER.email,
    email_confirm: true,
    user_metadata: { full_name: DEV_USER.fullName },
  });
  if (created.error && created.error.code !== "email_exists") throw created.error;

  const link = await admin.auth.admin.generateLink({ type: "magiclink", email: DEV_USER.email });
  if (link.error) throw link.error;

  // The dev user administers the local instance (admin panel testing)
  await admin.from("profiles").update({ is_admin: true }).eq("id", link.data.user.id);

  const supabase = await createClient();
  const { error } = await supabase.auth.verifyOtp({ type: "magiclink", token_hash: link.data.properties.hashed_token });
  if (error) throw error;

  return NextResponse.redirect(new URL(next, request.nextUrl.origin), { status: 303 });
}
