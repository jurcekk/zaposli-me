import "server-only";
import { lookup } from "node:dns";
import http from "node:http";
import https from "node:https";
import { isIP } from "node:net";
import { siteUrl } from "@/lib/email/links";
import { isBlockedAddress } from "./address";
import { robotsAllows } from "./robots";

/**
 * Reads a job posting from a link the person gave. Guarded because the server makes the request:
 * http(s) on default ports only, and every connection (redirects too) is checked after DNS resolution,
 * at connect time, so private and internal addresses can't be reached. robots.txt is respected.
 */

export type FetchJobError = "invalid_url" | "linkedin" | "blocked" | "robots" | "unreachable" | "not_html" | "no_text";
export class FetchJobFailure extends Error {
  constructor(readonly code: FetchJobError) {
    super(code);
  }
}

const AGENT = "rezime-ats-check";
const MAX_BYTES = 2_000_000;
const TIMEOUT_MS = 10_000;

// Connect-time check: the address the socket uses is the one validated
const safeLookup: typeof lookup = ((hostname: string, options: object, callback: (...args: unknown[]) => void) => {
  lookup(hostname, { ...options, all: true }, (error, addresses) => {
    if (error) return callback(error);
    const list = addresses as { address: string; family: number }[];
    if (!list.length || list.some((entry) => isBlockedAddress(entry.address))) {
      return callback(Object.assign(new Error("Blocked address"), { code: "EBLOCKED" }));
    }
    const wantsAll = (options as { all?: boolean }).all;
    return wantsAll ? callback(null, list) : callback(null, list[0].address, list[0].family);
  });
}) as typeof lookup;

/** Validates a link before any request. Exported for tests. */
export function checkUrl(raw: string): URL {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new FetchJobFailure("invalid_url");
  }
  if (!["http:", "https:"].includes(url.protocol) || url.username || url.password) throw new FetchJobFailure("invalid_url");
  if (url.port && url.port !== "80" && url.port !== "443") throw new FetchJobFailure("invalid_url");
  if (/(^|\.)linkedin\.com$/i.test(url.hostname)) throw new FetchJobFailure("linkedin");
  // Node connects to an IP address without a DNS lookup, so safeLookup never sees it: check it here.
  // (The URL parser already turns forms like http://2130706433/ into 127.0.0.1.)
  const host = url.hostname.replace(/^\[|\]$/g, "");
  if (isIP(host) && isBlockedAddress(host)) throw new FetchJobFailure("blocked");
  return url;
}

type Response = { status: number; type: string; body: string; location: string | null };

function request(url: URL): Promise<Response> {
  return new Promise((resolve, reject) => {
    const client = url.protocol === "https:" ? https : http;
    const req = client.get(
      url,
      {
        lookup: safeLookup,
        timeout: TIMEOUT_MS,
        headers: { "User-Agent": `${AGENT} (+${siteUrl()})`, Accept: "text/html,text/plain;q=0.9", "Accept-Encoding": "identity" },
      },
      (res) => {
        const chunks: Buffer[] = [];
        let size = 0;
        res.on("data", (chunk: Buffer) => {
          size += chunk.length;
          if (size > MAX_BYTES) req.destroy(new Error("Too large"));
          else chunks.push(chunk);
        });
        res.on("end", () =>
          resolve({
            status: res.statusCode ?? 0,
            type: String(res.headers["content-type"] ?? ""),
            body: Buffer.concat(chunks).toString("utf8"),
            location: typeof res.headers.location === "string" ? res.headers.location : null,
          }),
        );
        res.on("error", reject);
      },
    );
    req.on("timeout", () => req.destroy(new Error("Timeout")));
    req.on("error", reject);
  });
}

async function get(start: URL): Promise<Response & { url: URL }> {
  let url = start;
  for (let hop = 0; hop < 4; hop++) {
    let response: Response;
    try {
      response = await request(url);
    } catch (error) {
      throw new FetchJobFailure((error as { code?: string }).code === "EBLOCKED" ? "blocked" : "unreachable");
    }
    if (response.status >= 300 && response.status < 400 && response.location) {
      url = checkUrl(new URL(response.location, url).toString());
      continue;
    }
    return { ...response, url };
  }
  throw new FetchJobFailure("unreachable");
}

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };

/** Visible text of an HTML page, with line breaks at block elements. */
export function htmlToText(html: string): { title: string | null; text: string } {
  const title = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? null;
  const decode = (value: string) =>
    value.replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (entity, name: string) => {
      if (name[0] === "#") {
        const code = name[1].toLowerCase() === "x" ? parseInt(name.slice(2), 16) : parseInt(name.slice(1), 10);
        return Number.isFinite(code) ? String.fromCodePoint(code) : entity;
      }
      return ENTITIES[name.toLowerCase()] ?? entity;
    });
  const text = html
    .replace(/<(script|style|noscript|svg|template|head|nav|footer)\b[\s\S]*?<\/\1>/gi, " ")
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<(br|\/p|\/div|\/li|\/h[1-6]|\/tr|\/section|\/article|\/ul|\/ol)\b[^>]*>/gi, "\n")
    .replace(/<li\b[^>]*>/gi, "\n- ")
    .replace(/<[^>]+>/g, " ");
  const lines = decode(text)
    .split("\n")
    .map((line) => line.replace(/\s+/g, " ").trim())
    .filter(Boolean);
  return { title: title ? decode(title).replace(/\s+/g, " ").trim() : null, text: lines.join("\n") };
}

export async function fetchJobText(raw: string): Promise<{ url: string; title: string | null; text: string }> {
  const url = checkUrl(raw.trim());
  const robots = await get(new URL("/robots.txt", url)).catch(() => null);
  if (robots && robots.status === 200 && !robotsAllows(robots.body, url.pathname + url.search, AGENT)) {
    throw new FetchJobFailure("robots");
  }
  const page = await get(url);
  if (page.status >= 400) throw new FetchJobFailure("unreachable");
  if (!/text\/(html|plain)/i.test(page.type)) throw new FetchJobFailure("not_html");
  const { title, text } = /html/i.test(page.type) ? htmlToText(page.body) : { title: null, text: page.body.trim() };
  // Pages that build their content with JavaScript come back almost empty: ask for the text instead
  if (text.length < 300) throw new FetchJobFailure("no_text");
  return { url: page.url.toString(), title, text: text.slice(0, 20_000) };
}
