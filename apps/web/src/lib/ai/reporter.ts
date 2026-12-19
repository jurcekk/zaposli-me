import "server-only";
import type { AiEvent, AiPhase } from "@/lib/ai/events";
import type { AiProgress } from "@/lib/ai/structured";

/** A task's steps and how much of the progress bar each one takes (weights are relative). */
export type TaskPlan = readonly { key: string; weight: number }[];

const PROGRESS_EVERY_MS = 80;

/**
 * Turns a task's work into AiEvents: which step runs, what the model is doing, overall progress and
 * partial results. Progress only moves forward and only from real signals (finished steps, items
 * done, output received), so the bar is as exact as the work allows.
 */
export class TaskReporter {
  private readonly weights: number[];
  private total: number;
  private current = -1;
  private sent = 0;
  private lastSentAt = 0;
  private phase: AiPhase | null = null;

  constructor(
    private readonly plan: TaskPlan,
    private readonly send: (event: AiEvent) => void,
  ) {
    this.weights = plan.map((step) => step.weight);
    this.total = this.weights.reduce((sum, weight) => sum + weight, 0) || 1;
  }

  /** A later step that won't run this time (e.g. no link to fetch): its share goes to the others. */
  skip(key: string) {
    const index = this.plan.findIndex((step) => step.key === key);
    if (index <= this.current) return;
    this.weights[index] = 0;
    this.total = this.weights.reduce((sum, weight) => sum + weight, 0) || 1;
  }

  /** Starts a step of the plan (steps may be skipped, never revisited). */
  step(key: string) {
    const index = this.plan.findIndex((step) => step.key === key);
    if (index < 0) throw new Error(`Unknown step "${key}"`);
    this.current = index;
    this.phase = null;
    this.send({ type: "step", step: key });
    this.setPhase("working");
    this.progress(this.start(index), true);
  }

  /** Progress inside the current step, 0..1 (e.g. jobs scored / jobs to score). */
  fraction(value: number) {
    if (this.current < 0) return;
    this.progress(this.start(this.current) + (this.weights[this.current] / this.total) * Math.min(1, Math.max(0, value)));
  }

  partial(data: unknown) {
    this.send({ type: "partial", data });
  }

  /** Progress callbacks for one AI call in the current step; `preview` turns the partial JSON into what the page shows. */
  ai(preview: (partial: unknown) => unknown = (partial) => partial): AiProgress {
    return {
      thinking: () => this.setPhase("thinking"),
      writing: (fraction, partial) => {
        this.setPhase("writing");
        this.fraction(fraction);
        if (partial !== null && partial !== undefined) this.partial(preview(partial));
      },
    };
  }

  private setPhase(phase: AiPhase) {
    if (this.phase === phase) return;
    this.phase = phase;
    this.send({ type: "phase", phase });
  }

  private start(index: number) {
    return this.weights.slice(0, index).reduce((sum, weight) => sum + weight, 0) / this.total;
  }

  private progress(value: number, force = false) {
    const now = Date.now();
    if (value <= this.sent || (!force && now - this.lastSentAt < PROGRESS_EVERY_MS && value - this.sent < 0.05)) return;
    this.sent = value;
    this.lastSentAt = now;
    this.send({ type: "progress", value: Math.round(value * 1000) / 1000 });
  }
}

/**
 * Runs a task and streams its events as NDJSON. `run` returns the result sent with "done"; a thrown
 * error becomes an "error" event with the code `errorCode` gives it.
 */
export function streamTask(
  plan: TaskPlan,
  run: (reporter: TaskReporter) => Promise<unknown>,
  errorCode: (error: unknown) => string,
): Response {
  const encoder = new TextEncoder();
  const body = new ReadableStream<Uint8Array>({
    async start(controller) {
      let open = true;
      const send = (event: AiEvent) => {
        if (!open) return;
        try {
          controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`));
        } catch {
          open = false; // the browser went away: the task still finishes and saves its result
        }
      };
      try {
        const data = await run(new TaskReporter(plan, send));
        send({ type: "progress", value: 1 });
        send({ type: "done", data: data ?? null });
      } catch (error) {
        send({ type: "error", error: errorCode(error) });
      }
      if (open) controller.close();
    },
  });
  return new Response(body, {
    headers: {
      "content-type": "application/x-ndjson; charset=utf-8",
      "cache-control": "no-store",
      "x-accel-buffering": "no",
    },
  });
}

/** A task-specific error the page shows with its own message (e.g. no_cv, too_short). */
export class TaskError extends Error {
  constructor(readonly code: string) {
    super(code);
  }
}
