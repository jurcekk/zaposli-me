"use client";

import { Children, useCallback, useEffect, useRef, useState, type ReactNode } from "react";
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
 */
export function useAiTask<R = unknown, P = unknown>(task: string) {
  const [state, setState] = useState<AiTaskState<R, P>>({ status: "idle" });
  const busy = useRef(false);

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
                setState({ status: "done", result: event.data as R });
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
  return { state, run, reset, running: state.status === "running" };
}

/** The spinning gradient orb that means "the AI is on it". */
export function AiOrb({ size = "md" }: { size?: "sm" | "md" }) {
  const sizes = { sm: "size-9 text-base", md: "size-14 text-2xl" };
  return (
    <span aria-hidden className={`relative inline-flex shrink-0 ${sizes[size]}`}>
      <span className="absolute inset-0 animate-spin-slow rounded-full bg-[conic-gradient(var(--color-violet-500),var(--color-fuchsia-500),var(--color-brand-500),var(--color-violet-500))]" />
      <span className="absolute inset-[3px] flex items-center justify-center rounded-full bg-white">
        <span className="animate-float">✨</span>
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
      <div className="flex items-center gap-4">
        <AiOrb />
        <div className="min-w-0 flex-1">
          <p className="truncate text-lg font-black text-slate-800">{current?.label ?? "…"}</p>
          <p className="flex items-center gap-2 text-sm font-extrabold">
            <span className="ai-text">
              {phases[state.phase]}
              <span className="animate-pulse">…</span>
            </span>
            <span className="tabular-nums text-slate-400">{seconds} s</span>
          </p>
        </div>
        <span className="ai-text text-3xl font-black tabular-nums">{pct}%</span>
      </div>

      <div className="relative">
        <ProgressBar value={state.progress} color="ai" size="lg" label={current?.label} />
        {/* No exact signal while the model prepares or thinks: a moving glint shows it is working */}
        {state.phase !== "writing" && state.progress < 1 && (
          <span aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden rounded-full">
            <span className="absolute inset-y-0 left-0 w-1/4 animate-glide rounded-full bg-gradient-to-r from-transparent via-fuchsia-400/45 to-transparent" />
          </span>
        )}
      </div>

      {steps.length > 1 && (
        <ol className="flex flex-wrap gap-2">
          {steps.map((step, i) => {
            const done = i < index;
            const active = i === index;
            return (
              <li
                key={step.key}
                className={`chip border-2 ${
                  done
                    ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                    : active
                      ? "border-violet-300 bg-violet-50 text-violet-700"
                      : "border-slate-200 bg-white text-slate-400"
                }`}
              >
                <span aria-hidden className={done ? "animate-pop" : active ? "animate-pulse" : ""}>
                  {done ? "✓" : active ? "●" : "○"}
                </span>
                {step.label}
              </li>
            );
          })}
        </ol>
      )}

      {preview && <div className="border-t-2 border-dashed border-violet-100 pt-4">{children}</div>}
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
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/30 p-4 backdrop-blur-sm sm:items-center" role="dialog" aria-modal="true">
      <AiLoader {...props} className={`w-full max-w-xl bg-white shadow-2xl ${props.className ?? ""}`} />
    </div>
  );
}
