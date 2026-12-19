import "server-only";
import { partialParse } from "openai/_vendor/partial-json-parser/parser";
import { zodTextFormat } from "openai/helpers/zod";
import type { z } from "zod";
import { openai } from "@/lib/ai/client";

/** Receives what one AI call is doing while it streams. */
export type AiProgress = {
  /** The model started reasoning: nothing written yet */
  thinking(): void;
  /** Output received so far: `fraction` compares its length with the expected length (0..1); `partial` is the JSON so far */
  writing(fraction: number, partial: unknown): void;
};

type GenerateInput<S extends z.ZodType> = {
  schema: S;
  /** Name of the JSON schema sent to OpenAI */
  name: string;
  model: string;
  instructions: string;
  input: string;
  /** Typical length of the JSON answer, in characters: the progress bar's 100% */
  expectedChars: number;
};

const PARTIAL_EVERY_MS = 100;

/**
 * One structured-output call (Responses API + JSON schema). With `progress`, the answer is streamed and
 * reported as it arrives, so the page can show real progress and the result taking shape; without it,
 * a plain request.
 */
export async function generate<S extends z.ZodType>(
  { schema, name, model, instructions, input, expectedChars }: GenerateInput<S>,
  progress?: AiProgress,
): Promise<z.infer<S>> {
  const text = { format: zodTextFormat(schema, name) };
  if (!progress) {
    const response = await openai().responses.parse({ model, instructions, input, text });
    if (!response.output_parsed) throw new Error(`The model returned no ${name}`);
    return response.output_parsed as z.infer<S>;
  }

  const stream = openai().responses.stream({ model, instructions, input, text });
  let output = "";
  let lastReport = 0;
  stream.on("response.output_item.added", (event) => {
    if (event.item.type === "reasoning") progress.thinking();
  });
  stream.on("response.output_text.delta", (event) => {
    output += event.delta;
    const now = Date.now();
    if (now - lastReport < PARTIAL_EVERY_MS) return;
    lastReport = now;
    progress.writing(Math.min(0.97, output.length / expectedChars), readPartial(output));
  });
  const response = await stream.finalResponse();
  if (!response.output_parsed) throw new Error(`The model returned no ${name}`);
  if (process.env.NODE_ENV === "development") {
    console.info(`AI ${name}: ${output.length} chars written (expected ${expectedChars})`);
  }
  progress.writing(1, response.output_parsed);
  return response.output_parsed as z.infer<S>;
}

/** The JSON received so far as an object, or null while it can't be read yet. */
export function readPartial(json: string): unknown {
  try {
    return partialParse(json);
  } catch {
    return null;
  }
}
