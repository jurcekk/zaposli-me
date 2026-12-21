import { describe, expect, it } from "vitest";
import en from "@/i18n/dictionaries/en.json";
import sr from "@/i18n/dictionaries/sr.json";
import { ERROR_KINDS, errorDetail, errorKind, type ErrorKind } from "./errors";

describe("errorKind", () => {
  // Texts the crawler has really stored
  const cases: [string, ErrorKind][] = [
    ["RuntimeError: OPENAI_API_KEY is not set (see crawler/.env)", "openai_key"],
    ["Error code: 429 - {'error': {'message': 'You exceeded your current quota…', 'code': 'insufficient_quota'}}", "openai_key"],
    ["AuthenticationError: Error code: 401 - {'error': {'message': 'Incorrect API key provided'}}", "openai_key"],
    ["APIConnectionError: Connection error.", "openai"],
    ["RuntimeError: Jooble rejected the API key (403)", "jooble_key"],
    ["Error: BrowserType.launch: Executable doesn't exist at /Users/x/Library/Caches/ms-playwright/chromium-1187/chrome", "browser"],
    ["OperationalError: database is locked", "database"],
    ["RobotsDisallowed: https://www.linkedin.com/redir/redirect?url=x", "robots"],
    ["https://www.linkedin.com/redir/redirect?url=http%3A%2F%2Fwww%2Equest%2Ecom&urlhash=LC_T&trk=about_website", "robots"],
    ["Not a careers page", "not_careers"],
    ["No careers page found", "no_careers"],
    ["ListingError: No postings found on https://www.helloworld.rs/oglasi-za-posao", "empty"],
    ["ListingError: HTTP 403: https://www.helloworld.rs/oglasi-za-posao/stranica/30", "blocked"],
    ["PageLoadError: HTTP 404: https://firma.rs/karijera", "not_found"],
    ["Client error '403 Forbidden' for url 'https://x.rs/404'", "blocked"],
    ["HTTPError: HTTP 503 (3 attempts): https://poslovi.infostud.com/oglasi-za-posao-it", "server"],
    ["https://www.vivifyideas.com/: Page.goto: net::ERR_SSL_UNRECOGNIZED_NAME_ALERT at https://www.vivifyideas.com/", "certificate"],
    ["http://www.team-sava.com/: Page.goto: net::ERR_CERT_COMMON_NAME_INVALID at http://www.team-sava.com/", "certificate"],
    ["https://x.rs/: Page.goto: Timeout 30000ms exceeded.", "timeout"],
    ["HTTPError: The read operation timed out (3 attempts): https://x.rs/", "timeout"],
    ["http://www.gigatronshop.com/: Page.goto: net::ERR_NAME_NOT_RESOLVED at http://www.gigatronshop.com/", "network"],
    ["ConnectError: [Errno 8] nodename nor servname provided, or not known", "network"],
    ["KeyError: 'items'", "unknown"],
    ["", "unknown"],
  ];
  it.each(cases)("%s", (text, kind) => {
    expect(errorKind(text)).toBe(kind);
  });

  it("every kind is explained in both languages", () => {
    for (const dict of [sr, en]) expect(Object.keys(dict.errors.kinds).sort()).toEqual([...ERROR_KINDS].sort());
  });
});

describe("errorDetail", () => {
  it("drops terminal colors and boxes", () => {
    const box = "Executable doesn't exist at /x\n╔══════════╗\n║ \u001b[31mRun\u001b[0m   playwright install ║\n╚══════════╝";
    expect(errorDetail(box)).toBe("Executable doesn't exist at /x\nRun playwright install");
  });

  it("cuts very long texts", () => {
    expect(errorDetail("x".repeat(50_000))).toHaveLength(1501);
  });
});
