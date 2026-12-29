"use client";

import { Children, useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { Check, Circle, LoaderCircle, Sparkles } from "lucide-react";
import { ProgressBar } from "@/components/ui";
import type { AiEvent, AiPhase } from "@/lib/ai/events";

export type AiTaskState<R, P> =
  | { status: "idle" }
  | { status: "running"; step: string | null; phase: AiPhase; progress: number; partial: P | null }
  | { status: "done"; result: R }
  | { status: "error"; error: string };

/**
 * Runs an AI task (/api/ai/<task>) and follows its event stream. `run` resolves with the result, or null
 * after an error (the error code is in `state`).
 *
 * Next.js keeps a page the person leaves, hidden, and shows it again as it was (Activity, see
 * cacheComponents). So "done", which waits for the result's page to open, ends when the page is hidden,
 * and a task that ends while it is hidden doesn't show it. `isShown` tells whether the page is still on
 * screen: only then may a result open its page, else it would take the person away from where they went.
 */
export function useAiTask<R = unknown, P = unknown>(task: string) {
  const [state, setState] = useState<AiTaskState<R, P>>({ status: "idle" });
  const busy = useRef(false);
  const shown = useRef(true);

  useLayoutEffect(() => {
    shown.current = true;
    return () => {
      shown.current = false;
      setState((current) => (current.status === "done" ? { status: "idle" } : current));
    };
  }, []);

  const run = useCallback(
    async (input: unknown): Promise<R | null> => {
      if (busy.current) return null;
      busy.current = true;
      let running = { status: "running" as const, step: null as string | null, phase: "working" as AiPhase, progress: 0, partial: null as P | null };
      setState(running);
      const update = (patch: Partial<typeof running>) => {
        running = { ...running, ...patch };
        setState(running);
      };
      try {
        const response = await fetch(`/api/ai/${task}`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(input),
        });
        if (!response.ok || !response.body) {
          const body = (await response.json().catch(() => null)) as { error?: string } | null;
          setState({ status: "error", error: body?.error ?? "failed" });
          return null;
        }
        const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
        let buffer = "";
        for (;;) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += value;
          let newline: number;
          while ((newline = buffer.indexOf("\n")) >= 0) {
            const line = buffer.slice(0, newline).trim();
            buffer = buffer.slice(newline + 1);
            if (!line) continue;
            const event = JSON.parse(line) as AiEvent;
            switch (event.type) {
              case "step":
                update({ step: event.step, partial: null });
                break;
              case "phase":
                update({ phase: event.phase });
                break;
              case "progress":
                update({ progress: Math.max(running.progress, event.value) });
                break;
              case "partial":
                update({ partial: event.data as P });
                break;
              case "done":
                setState(shown.current ? { status: "done", result: event.data as R } : { status: "idle" });
                return event.data as R;
              case "error":
                setState({ status: "error", error: event.error });
                return null;
            }
          }
        }
        setState({ status: "error", error: "failed" }); // the stream ended without a result
        return null;
      } catch {
        setState({ status: "error", error: "connection" });
        return null;
      } finally {
        busy.current = false;
      }
    },
    [task],
  );

  const reset = useCallback(() => setState({ status: "idle" }), []);
  const isShown = useCallback(() => shown.current, []);
  return { state, run, reset, isShown, running: state.status === "running" };
}

/** A sparkle inside a turning violet arc: "the AI is on it". */
export function AiOrb({ size = "md" }: { size?: "sm" | "md" }) {
  const sizes = { sm: "size-8 [&_svg]:size-3.5", md: "size-10 [&_svg]:size-4" };
  return (
    <span aria-hidden className={`relative inline-flex shrink-0 ${sizes[size]}`}>
      <span className="absolute inset-0 animate-spin-slow rounded-full bg-[conic-gradient(from_0deg,transparent_0deg,var(--color-violet-400)_300deg,transparent_360deg)]" />
      <span className="absolute inset-[1.5px] flex items-center justify-center rounded-full bg-surface text-violet-300">
        <Sparkles strokeWidth={1.75} />
      </span>
    </span>
  );
}

export type AiStepLabels = Record<string, string>;
export type AiPhaseLabels = Record<AiPhase, string>;

/**
 * Loading card for a running AI task: the current step and what the model is doing, the real progress
 * (finished steps plus output received), the steps of the plan, and a live preview (children).
 */
export function AiLoader({
  state,
  steps,
  phases,
  children,
  className = "",
}: {
  state: Extract<AiTaskState<unknown, unknown>, { status: "running" }>;
  /** The task's steps in order, with their labels */
  steps: { key: string; label: string }[];
  phases: AiPhaseLabels;
  children?: ReactNode;
  className?: string;
}) {
  const index = Math.max(0, steps.findIndex((step) => step.key === state.step));
  const current = steps[index];
  const pct = Math.round(state.progress * 100);
  const seconds = useSeconds();
  const preview = Children.toArray(children).length > 0;
  return (
    <div role="status" aria-live="polite" className={`ai-card animate-rise space-y-4 p-5 ${className}`}>
      <div className="flex items-center gap-3.5">
        <AiOrb />
        <div className="min-w-0 flex-1">
          <p className="truncate font-medium text-fg">{current?.label ?? "…"}</p>
          <p className="flex items-center gap-2 text-sm">
            <span className="ai-text">
              {phases[state.phase]}
              <span className="animate-pulse">…</span>
            </span>
            <span className="font-mono text-xs tabular-nums text-fg-subtle">{seconds}s</span>
          </p>
        </div>
        <span className="font-mono text-xl font-medium tabular-nums text-fg">{pct}%</span>
      </div>

      <div className="relative">
        <ProgressBar value={state.progress} color="ai" size="md" label={current?.label} />
        {/* No exact signal while the model prepares or thinks: a moving glint shows it is working */}
        {state.phase !== "writing" && state.progress < 1 && (
          <span aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden rounded-full">
            <span className="absolute inset-y-0 left-0 w-1/4 animate-glide rounded-full bg-gradient-to-r from-transparent via-violet-300/50 to-transparent" />
          </span>
        )}
      </div>

      {steps.length > 1 && (
        <ol className="flex flex-wrap gap-1.5">
          {steps.map((step, i) => {
            const done = i < index;
            const active = i === index;
            return (
              <li key={step.key} className={`chip ${done ? "tone-success" : active ? "tone-ai" : "text-fg-subtle"}`}>
                {done ? (
                  <Check aria-hidden />
                ) : active ? (
                  <LoaderCircle aria-hidden className="animate-spin" />
                ) : (
                  <Circle aria-hidden />
                )}
                {step.label}
              </li>
            );
          })}
        </ol>
      )}

      {preview && <div className="border-t border-line pt-4">{children}</div>}
    </div>
  );
}

/** Whole seconds since the component appeared. */
function useSeconds() {
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    const start = Date.now();
    const timer = setInterval(() => setSeconds(Math.floor((Date.now() - start) / 1000)), 1000);
    return () => clearInterval(timer);
  }, []);
  return seconds;
}

/** AiLoader in a dialog over the page, for AI actions started from a button. */
export function AiOverlay(props: Parameters<typeof AiLoader>[0]) {
  return (
    <div className="fixed inset-0 z-50 flex animate-fade items-end justify-center bg-black/60 p-4 backdrop-blur-sm sm:items-center" role="dialog" aria-modal="true">
      <AiLoader {...props} className={`w-full max-w-xl shadow-2xl shadow-black/60 ${props.className ?? ""}`} />
    </div>
  );
}
