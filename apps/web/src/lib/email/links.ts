import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import type { Locale } from "@/i18n/config";

/** Absolute links in emails, and signed unsubscribe links that work without signing in. */

export function siteUrl(): string {
  return (process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000").replace(/\/$/, "");
}

function signature(userId: string): string {
  const secret = process.env.EMAIL_LINK_SECRET;
  if (!secret) throw new Error("EMAIL_LINK_SECRET is not set");
  return createHmac("sha256", secret).update(`unsubscribe:${userId}`).digest("base64url");
}

export function verifyUnsubscribe(userId: string, given: string): boolean {
  const expected = Buffer.from(signature(userId));
  const actual = Buffer.from(given);
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

function query(userId: string): string {
  return new URLSearchParams({ u: userId, s: signature(userId) }).toString();
}

/** Page with a confirm button (link scanners that open links don't unsubscribe anyone). */
export function unsubscribePageUrl(userId: string, locale: Locale): string {
  return `${siteUrl()}/${locale}/unsubscribe?${query(userId)}`;
}

/** RFC 8058 one-click target for the List-Unsubscribe header (mail clients POST to it). */
export function oneClickUnsubscribeUrl(userId: string): string {
  return `${siteUrl()}/api/email/unsubscribe?${query(userId)}`;
}
