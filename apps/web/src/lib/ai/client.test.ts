import OpenAI from "openai";
import { afterEach, describe, expect, it, vi } from "vitest";
import { aiErrorCode, hasOpenAIKey, MissingKeyError, openai } from "./client";

describe("OpenAI key errors", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("refuses to call OpenAI without a key", () => {
    vi.stubEnv("OPENAI_API_KEY", "  ");
    expect(hasOpenAIKey()).toBe(false);
    expect(() => openai()).toThrow(MissingKeyError);
  });

  it("tells the person to fix their key when it's missing, wrong or out of credit", () => {
    const headers = new Headers();
    expect(aiErrorCode(new MissingKeyError())).toBe("no_key");
    expect(aiErrorCode(new OpenAI.AuthenticationError(401, undefined, "Incorrect API key", headers))).toBe("no_key");
    expect(aiErrorCode(new OpenAI.RateLimitError(429, { code: "insufficient_quota" }, "No credit", headers))).toBe("no_key");
  });

  it("separates outages from other failures", () => {
    const headers = new Headers();
    expect(aiErrorCode(new OpenAI.RateLimitError(429, { code: "rate_limit_exceeded" }, "Slow down", headers))).toBe("service");
    expect(aiErrorCode(new OpenAI.InternalServerError(500, undefined, "Oops", headers))).toBe("service");
    expect(aiErrorCode(new OpenAI.BadRequestError(400, undefined, "Bad input", headers))).toBe("failed");
    expect(aiErrorCode(new Error("parse"))).toBe("failed");
  });
});
