import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { defaultLocale, isLocale } from "@/i18n/config";

const SIGNED_IN_SECTIONS = new Set(["admin", "assistant", "ats", "cv", "letters", "matches", "learn", "settings", "tracker"]);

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

  // 1) Locale in the path: /jobs -> /sr/jobs
  const isAuthRoute = pathname.startsWith("/auth/");
  const firstSegment = pathname.split("/")[1];
  if (!isAuthRoute && !isLocale(firstSegment)) {
    const url = request.nextUrl.clone();
    url.pathname = `/${preferredLocale(request)}${pathname === "/" ? "" : pathname}`;
    return NextResponse.redirect(url);
  }

  // 2) Refresh the Supabase session (cookies)
  let response = NextResponse.next({ request });
  const supabase = createServerClient(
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

  // 3) Signed-in area: send visitors to the login page first (pages check admin rights themselves)
  if (isLocale(firstSegment) && SIGNED_IN_SECTIONS.has(pathname.split("/")[2]) && !data?.claims) {
    const url = request.nextUrl.clone();
    url.pathname = `/${firstSegment}/login`;
    url.search = `?next=${encodeURIComponent(pathname)}`;
    const redirect = NextResponse.redirect(url);
    response.cookies.getAll().forEach((cookie) => redirect.cookies.set(cookie));
    return redirect;
  }

  if (isLocale(firstSegment)) {
    response.cookies.set("locale", firstSegment, { path: "/", maxAge: 60 * 60 * 24 * 365 });
  }
  return response;
}

export const config = {
  matcher: [
    // Everything except API routes (no locale, no session), static files and Next.js internals
    "/((?!api/|_next/static|_next/image|favicon.ico|robots.txt|sitemap.xml|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|txt|xml)$).*)",
  ],
};
