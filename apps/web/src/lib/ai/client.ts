import "server-only";
import OpenAI from "openai";

/** Larger model for reviews, tailoring, letters and the assistant; smaller one for extraction. */
export const MODELS = {
  smart: process.env.OPENAI_MODEL_SMART || "gpt-5.5",
  fast: process.env.OPENAI_MODEL_FAST || "gpt-5.4-mini",
};

let client: OpenAI | null = null;

export function openai(): OpenAI {
  client ??= new OpenAI({ apiKey: process.env.OPENAI_API_KEY, maxRetries: 2, timeout: 120_000 });
  return client;
}

/** OpenAI failures the user can't fix by changing their input (quota, outage, auth). */
export function isServiceError(error: unknown): boolean {
  return error instanceof OpenAI.APIError && !(error instanceof OpenAI.BadRequestError);
}
