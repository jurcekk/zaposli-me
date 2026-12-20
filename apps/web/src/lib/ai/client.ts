import "server-only";
import OpenAI from "openai";

/**
 * Both default to GPT-6 Luna, OpenAI's cheapest model, which is good at reading and reviewing documents.
 * `smart` writes for the person (CV review, tailored CV, cover letter) and can be pointed at a larger
 * model; `fast` reads (CV parsing, matching, ATS check, paragraph rewrites).
 */
export const DEFAULT_MODEL = "gpt-6-luna";

export const MODELS = {
  smart: process.env.OPENAI_MODEL_SMART || DEFAULT_MODEL,
  fast: process.env.OPENAI_MODEL_FAST || DEFAULT_MODEL,
  // Must be the crawler's model too: job and CV vectors are compared with each other
  embedding: process.env.OPENAI_EMBEDDING_MODEL || "text-embedding-3-small",
};

/**
 * Style for Serbian text addressed to the person (tips, reviews, verdicts). Appended to prompts whose
 * output may be Serbian: we don't know the person's gender, so the text must not assume it.
 */
export const SERBIAN_STYLE = `When writing Serbian (Latin script): address the person with "ti" and never assume
their gender. Avoid gendered past-tense verbs and adjectives (radio/radila, bio/bila, siguran/sigurna,
spreman/spremna); rephrase with nouns or the present tense ("Ako imaš iskustva sa testiranjem…",
"Iskustvo sa Dockerom…", "Navedi…"). "Kandidat" as a generic noun is fine.`;

let client: OpenAI | null = null;

/** Thrown when OPENAI_API_KEY isn't set: every AI feature needs the person's own key. */
export class MissingKeyError extends Error {
  constructor() {
    super("OPENAI_API_KEY is not set (apps/web/.env.local)");
  }
}

export function hasOpenAIKey(): boolean {
  return Boolean(process.env.OPENAI_API_KEY?.trim());
}

export function openai(): OpenAI {
  if (!hasOpenAIKey()) throw new MissingKeyError();
  client ??= new OpenAI({ apiKey: process.env.OPENAI_API_KEY, maxRetries: 2, timeout: 120_000 });
  return client;
}

/**
 * What to tell the person when an AI call fails:
 * - no_key: the key is missing, wrong, or its account has no credit (they fix it in OpenAI / .env.local)
 * - service: OpenAI is down or rate-limiting (try later)
 * - failed: anything else
 */
export function aiErrorCode(error: unknown): "no_key" | "service" | "failed" {
  if (error instanceof MissingKeyError) return "no_key";
  if (error instanceof OpenAI.AuthenticationError || error instanceof OpenAI.PermissionDeniedError) return "no_key";
  // No credit left, or the key hit its own spend limit (code api_key_spend_limit_exceeded): the person must act
  if (error instanceof OpenAI.RateLimitError && (error.type === "insufficient_quota" || error.code === "insufficient_quota"))
    return "no_key";
  if (error instanceof OpenAI.APIError && !(error instanceof OpenAI.BadRequestError)) return "service";
  return "failed";
}

/** The text's embedding vector, as stored in the database (lib/matching/vectors.ts compares them). */
export async function embed(text: string): Promise<Float32Array> {
  const response = await openai().embeddings.create({ model: MODELS.embedding, input: text.slice(0, 8000) });
  return Float32Array.from(response.data[0].embedding);
}
