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
    // What OpenAI returns when the key's own monthly spend limit is reached
    const spendLimit = { code: "api_key_spend_limit_exceeded", type: "insufficient_quota" };
    expect(aiErrorCode(new OpenAI.RateLimitError(429, spendLimit, "Spend limit", headers))).toBe("no_key");
  });

  it("separates outages from other failures", () => {
    const headers = new Headers();
    expect(aiErrorCode(new OpenAI.RateLimitError(429, { code: "rate_limit_exceeded" }, "Slow down", headers))).toBe("service");
    expect(aiErrorCode(new OpenAI.InternalServerError(500, undefined, "Oops", headers))).toBe("service");
    expect(aiErrorCode(new OpenAI.BadRequestError(400, undefined, "Bad input", headers))).toBe("failed");
    expect(aiErrorCode(new Error("parse"))).toBe("failed");
  });
});

describe("models", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("uses GPT-6 Luna for every text task unless another model is set", async () => {
    vi.stubEnv("OPENAI_MODEL_SMART", "");
    vi.stubEnv("OPENAI_MODEL_FAST", "");
    vi.resetModules();
    expect((await import("./client")).MODELS).toMatchObject({ smart: "gpt-6-luna", fast: "gpt-6-luna" });

    vi.stubEnv("OPENAI_MODEL_SMART", "gpt-6-sol");
    vi.resetModules();
    expect((await import("./client")).MODELS).toMatchObject({ smart: "gpt-6-sol", fast: "gpt-6-luna" });
  });
});
