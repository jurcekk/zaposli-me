import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { safeRedirectPath } from "@/lib/auth-providers";

export async function POST(request: NextRequest) {
  const supabase = await createClient();
  await supabase.auth.signOut();
  const form = await request.formData();
  const target = safeRedirectPath(form.get("next")?.toString(), "/sr");
  return NextResponse.redirect(new URL(target, request.nextUrl.origin), { status: 303 });
}
