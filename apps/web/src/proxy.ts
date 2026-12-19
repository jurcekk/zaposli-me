import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { defaultLocale, isLocale } from "@/i18n/config";
import type { Database } from "@/lib/database.types";
import { signInLocalUser } from "@/lib/local-user";

function preferredLocale(request: NextRequest) {
  const cookie = request.cookies.get("locale")?.value;
  if (isLocale(cookie)) return cookie;
  const accept = request.headers.get("accept-language") ?? "";
  // Serbian (and Croatian/Bosnian/Montenegrin) -> sr, any other language -> en
  const first = accept.split(",")[0]?.trim().toLowerCase() ?? "";
  if (!first || /^(sr|hr|bs|cnr|sh)\b/.test(first)) return defaultLocale;
  return "en";
}

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // 1) Locale in the path: /jobs -> /sr/jobs (API routes have none)
  const firstSegment = pathname.split("/")[1];
  const isApi = firstSegment === "api";
  if (!isApi && !isLocale(firstSegment)) {
    const url = request.nextUrl.clone();
    url.pathname = `/${preferredLocale(request)}${pathname === "/" ? "" : pathname}`;
    return NextResponse.redirect(url);
  }

  // 2) Refresh the Supabase session (cookies)
  let response = NextResponse.next({ request });
  const supabase = createServerClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options),
          );
        },
      },
    },
  );
  // Don't put code between createServerClient and getClaims (Supabase recommendation)
  const { data } = await supabase.auth.getClaims();

  // 3) No session yet: sign in as the local user (see lib/local-user.ts). The new session cookies go on
  // both the request (for this render) and the response, through setAll above.
  if (!data?.claims) {
    try {
      await signInLocalUser(supabase);
    } catch (error) {
      console.error("Local sign-in failed (is Supabase running? npm run db:start)", error);
    }
  }

  if (!isApi) response.cookies.set("locale", firstSegment, { path: "/", maxAge: 60 * 60 * 24 * 365 });
  return response;
}

export const config = {
  matcher: [
    // Everything except static files and Next.js internals
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|txt|xml)$).*)",
  ],
};
