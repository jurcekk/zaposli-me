import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function POST(request: NextRequest) {
  const supabase = await createClient();
  await supabase.auth.signOut();
  const form = await request.formData();
  const next = String(form.get("next") ?? "/sr");
  const target = next.startsWith("/") && !next.startsWith("//") ? next : "/sr";
  return NextResponse.redirect(new URL(target, request.nextUrl.origin), { status: 303 });
}
