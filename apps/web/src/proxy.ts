import { NextResponse, type NextRequest } from "next/server";
import { defaultLocale, isLocale } from "@/i18n/config";

/**
 * zaposli-me has no sign-in: it listens on 127.0.0.1 only (package.json scripts), so whoever reaches it is
 * on this computer. Two checks keep other web pages open in the same browser out:
 * - the Host must be this computer's name, so a site whose domain is pointed at 127.0.0.1 (DNS
 *   rebinding) can't read the app's pages;
 * - changes (POST and the like) must come from the app's own pages, which browsers tell with
 *   Sec-Fetch-Site and Origin. Server Actions check this themselves; it matters for the /api routes,
 *   which spend the person's OpenAI credit.
 */

function isLoopbackHost(host: string | null): boolean {
  if (!host) return false;
  const name = host.replace(/:\d+$/, "").toLowerCase();
  return name === "localhost" || name === "127.0.0.1" || name === "[::1]" || name.endsWith(".localhost");
}

function isCrossOrigin(request: NextRequest): boolean {
  const site = request.headers.get("sec-fetch-site");
  if (site && site !== "same-origin" && site !== "none") return true;
  const origin = request.headers.get("origin");
  if (!origin) return false;
  try {
    return new URL(origin).host !== request.headers.get("host");
  } catch {
    return true;
  }
}

function preferredLocale(request: NextRequest) {
  const cookie = request.cookies.get("locale")?.value;
  if (isLocale(cookie)) return cookie;
  const accept = request.headers.get("accept-language") ?? "";
  // Serbian (and Croatian/Bosnian/Montenegrin) -> sr, any other language -> en
  const first = accept.split(",")[0]?.trim().toLowerCase() ?? "";
  if (!first || /^(sr|hr|bs|cnr|sh)\b/.test(first)) return defaultLocale;
  return "en";
}

export function proxy(request: NextRequest) {
  if (!isLoopbackHost(request.headers.get("host"))) {
    return new NextResponse("zaposli-me only answers on localhost.", { status: 403 });
  }
  if (request.method !== "GET" && request.method !== "HEAD" && isCrossOrigin(request)) {
    return new NextResponse("Cross-origin requests are not allowed.", { status: 403 });
  }

  // Locale in the path: /jobs -> /sr/jobs (API routes have none)
  const { pathname } = request.nextUrl;
  const firstSegment = pathname.split("/")[1];
  if (firstSegment === "api") return NextResponse.next();
  if (!isLocale(firstSegment)) {
    const url = request.nextUrl.clone();
    url.pathname = `/${preferredLocale(request)}${pathname === "/" ? "" : pathname}`;
    return NextResponse.redirect(url);
  }

  const response = NextResponse.next();
  response.cookies.set("locale", firstSegment, { path: "/", maxAge: 60 * 60 * 24 * 365 });
  return response;
}

export const config = {
  matcher: [
    // Everything except static files and Next.js internals
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|txt|xml)$).*)",
  ],
};
