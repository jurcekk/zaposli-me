import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { safeRedirectPath } from "@/lib/auth-providers";

/** Return from OAuth sign-in: exchange the code for a session (creates the account on first sign-in). */
export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  const code = searchParams.get("code");
  const next = safeRedirectPath(searchParams.get("next"), "/sr");

  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) return NextResponse.redirect(`${origin}${next}`);
  }
  const locale = next.split("/")[1] === "en" ? "en" : "sr";
  return NextResponse.redirect(`${origin}/${locale}/login?error=1`);
}
