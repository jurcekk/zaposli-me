/**
 * What kind of problem a technical error text describes. The crawler stores such texts (crawl_runs.error,
 * companies.careers_error; see crawler/src/crawler/errors.py) and page errors carry them; the app shows
 * the kind's explanation (dictionaries, errors.kinds) and keeps the text itself folded away.
 */
export const ERROR_KINDS = [
  "openai_key", "openai", "jooble_key", "browser", "database", "robots", "not_careers", "no_careers", "empty",
  "not_found", "blocked", "server", "certificate", "timeout", "network", "unknown",
] as const;
export type ErrorKind = (typeof ERROR_KINDS)[number];

// The first match wins, so the specific ones come first
const PATTERNS: readonly [ErrorKind, RegExp][] = [
  ["openai_key", /OPENAI_API_KEY|insufficient_quota|invalid_api_key|incorrect api key|spend_limit|AuthenticationError|PermissionDeniedError/i],
  ["openai", /\bopenai\b|APIConnectionError|APITimeoutError|APIStatusError|InternalServerError|RateLimitError/i],
  ["jooble_key", /JOOBLE_API_KEY|Jooble rejected/i],
  ["browser", /Executable doesn't exist|playwright install|BrowserType\.launch/i],
  ["database", /database is locked|database or disk is full|readonly database|disk I\/O|SQLITE_|sqlite3?\.|ERR_SQLITE/i],
  // Before it had a name, a page closed to crawlers was stored as its bare address
  ["robots", /RobotsDisallowed|robots\.txt|^https?:\/\/\S+$/i],
  ["not_careers", /^Not a careers page/i],
  ["no_careers", /^No careers page found/i],
  ["empty", /No postings found/i],
];

// Around an HTTP status: "HTTP 403: https://…", "Client error '403 Forbidden' for url …"
const STATUS = /\bHTTP (\d{3})\b|'(\d{3}) [A-Z]/;

const NETWORK_PATTERNS: readonly [ErrorKind, RegExp][] = [
  ["certificate", /ERR_CERT|ERR_SSL|SSL:|certificate/i],
  ["timeout", /time[ds]?[ -]?out/i],
  [
    "network",
    /net::ERR_|nodename nor servname|Name or service not known|name resolution|getaddrinfo|ENOTFOUND|ECONN|ConnectError|connection (refused|reset|closed|attempts failed)|disconnected|unreachable|fetch failed|failed to fetch/i,
  ],
];

const find = (patterns: readonly [ErrorKind, RegExp][], text: string) => patterns.find(([, pattern]) => pattern.test(text))?.[0];

export function errorKind(text: string): ErrorKind {
  const known = find(PATTERNS, text.trim());
  if (known) return known;
  const status = STATUS.exec(text);
  if (status) {
    const code = Number(status[1] ?? status[2]);
    if (code === 404 || code === 410) return "not_found";
    if (code >= 500) return "server";
    if (code >= 400) return "blocked";
  }
  return find(NETWORK_PATTERNS, text) ?? "unknown";
}

const MAX_DETAIL_CHARS = 1500;

/** The technical text as it is shown when unfolded: without colors and box drawings, and cut to a sane length. */
export function errorDetail(text: string): string {
  const clean = text
    .replace(/\u001b\[[0-9;]*m/g, "")
    .replace(/[\u2500-\u257f]+/g, " ")
    .split("\n")
    .map((line) => line.replace(/[ \t]+/g, " ").trim())
    .filter(Boolean)
    .join("\n");
  return clean.length > MAX_DETAIL_CHARS ? `${clean.slice(0, MAX_DETAIL_CHARS)}…` : clean;
}
