/**
 * What an AI task streams to the browser, one JSON object per line (application/x-ndjson).
 * Shared by the server (lib/ai/reporter.ts) and the client (components/ai-task.tsx).
 */
export type AiPhase = "working" | "thinking" | "writing";

export type AiEvent =
  /** A step of the task's plan started */
  | { type: "step"; step: string }
  /** What happens inside the step: plain work, the model reasoning (no output yet), or the model writing */
  | { type: "phase"; phase: AiPhase }
  /** Overall progress 0..1, from finished steps and the output received in the current one */
  | { type: "progress"; value: number }
  /** The current step's result so far (e.g. a partially received JSON object) */
  | { type: "partial"; data: unknown }
  | { type: "done"; data: unknown }
  /** An error code the page translates (no_key, service, failed, or a task-specific one) */
  | { type: "error"; error: string };
