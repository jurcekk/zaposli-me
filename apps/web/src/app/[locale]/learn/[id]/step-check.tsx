"use client";

import { useOptimistic, useTransition } from "react";
import { toggleStep } from "../actions";

export function StepCheck({ planId, step, done, label }: { planId: string; step: number; done: boolean; label: string }) {
  const [, startTransition] = useTransition();
  const [checked, setChecked] = useOptimistic(done);
  return (
    <input
      type="checkbox"
      aria-label={label}
      checked={checked}
      onChange={(event) => {
        const next = event.target.checked;
        startTransition(async () => {
          setChecked(next);
          await toggleStep({ planId, step, done: next });
        });
      }}
      className="mt-1 size-5 shrink-0 accent-indigo-600"
    />
  );
}
