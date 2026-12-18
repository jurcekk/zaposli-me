import type { MetadataRoute } from "next";
import { siteUrl } from "@/lib/email/links";

// Signed-in pages and APIs aren't for search engines
const PRIVATE = ["admin", "assistant", "ats", "cv", "learn", "letters", "matches", "settings", "tracker", "unsubscribe", "login"];

export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/api/", "/auth/", ...PRIVATE.flatMap((section) => [`/sr/${section}`, `/en/${section}`])] },
    sitemap: `${siteUrl()}/sitemap.xml`,
  };
}
