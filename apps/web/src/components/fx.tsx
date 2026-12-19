"use client";

import { useEffect, useRef, useState } from "react";
import { scoreTier, TIER_STYLES } from "@/components/ui";

const reducedMotion = () =>
  typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

const CONFETTI_COLORS = ["#1a95ee", "#46aefc", "#84cbff", "#a78bfa", "#34d399", "#fbbf24"];

/** Bursts confetti over the page, for big moments only (skipped when the person prefers reduced motion). */
export function celebrate({ particles = 110 }: { particles?: number } = {}) {
  if (typeof document === "undefined" || reducedMotion()) return;
  const canvas = document.createElement("canvas");
  canvas.setAttribute("aria-hidden", "true");
  Object.assign(canvas.style, { position: "fixed", inset: "0", pointerEvents: "none", zIndex: "100" });
  const dpr = window.devicePixelRatio || 1;
  canvas.width = window.innerWidth * dpr;
  canvas.height = window.innerHeight * dpr;
  canvas.style.width = "100%";
  canvas.style.height = "100%";
  document.body.appendChild(canvas);
  const ctx = canvas.getContext("2d");
  if (!ctx) return canvas.remove();
  ctx.scale(dpr, dpr);

  const width = window.innerWidth;
  const pieces = Array.from({ length: particles }, (_, i) => {
    const fromLeft = i % 2 === 0;
    return {
      x: fromLeft ? width * 0.15 : width * 0.85,
      y: window.innerHeight * 0.65,
      vx: (fromLeft ? 1 : -1) * (3 + Math.random() * 7),
      vy: -(9 + Math.random() * 9),
      size: 6 + Math.random() * 6,
      rotation: Math.random() * Math.PI,
      spin: (Math.random() - 0.5) * 0.3,
      color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
      round: Math.random() < 0.3,
    };
  });

  const start = performance.now();
  const frame = (now: number) => {
    const elapsed = now - start;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    for (const p of pieces) {
      p.vy += 0.35;
      p.vx *= 0.99;
      p.x += p.vx;
      p.y += p.vy;
      p.rotation += p.spin;
      ctx.save();
      ctx.globalAlpha = Math.max(0, 1 - elapsed / 2600);
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rotation);
      ctx.fillStyle = p.color;
      if (p.round) {
        ctx.beginPath();
        ctx.arc(0, 0, p.size / 2, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillRect(-p.size / 2, -p.size / 3, p.size, p.size / 1.6);
      }
      ctx.restore();
    }
    if (elapsed < 2600) requestAnimationFrame(frame);
    else canvas.remove();
  };
  requestAnimationFrame(frame);
}

/** Fires confetti once when it mounts with `when` true (e.g. a new result was just shown). */
export function Celebrate({ when = true }: { when?: boolean }) {
  const fired = useRef(false);
  useEffect(() => {
    if (!when || fired.current) return;
    fired.current = true;
    celebrate();
  }, [when]);
  return null;
}

/** Counts up from 0 to the value when it appears. */
export function CountUp({ value, decimals = 0, duration = 900 }: { value: number; decimals?: number; duration?: number }) {
  const [shown, setShown] = useState(0);
  useEffect(() => {
    if (reducedMotion()) {
      const id = requestAnimationFrame(() => setShown(value));
      return () => cancelAnimationFrame(id);
    }
    let id = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      setShown(value * (1 - Math.pow(1 - t, 3)));
      if (t < 1) id = requestAnimationFrame(tick);
    };
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  }, [value, duration]);
  return <>{shown.toFixed(decimals)}</>;
}

/** Circular 0-100 score that fills up when it appears. */
export function ScoreRing({
  score,
  size = 72,
  stroke = 8,
  label,
  animate = true,
}: {
  score: number;
  size?: number;
  stroke?: number;
  label?: string;
  animate?: boolean;
}) {
  const [shown, setShown] = useState(animate ? 0 : score);
  useEffect(() => {
    if (!animate) return;
    const id = requestAnimationFrame(() => setShown(score));
    return () => cancelAnimationFrame(id);
  }, [score, animate]);
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const tier = TIER_STYLES[scoreTier(score)];
  return (
    <div className="relative inline-flex shrink-0 items-center justify-center" style={{ width: size, height: size }} role="img" aria-label={label ?? `${score}%`}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={radius} strokeWidth={stroke} className="fill-none stroke-white/10" />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={circumference * (1 - shown / 100)}
          className={`fill-none transition-[stroke-dashoffset] duration-1000 ease-out ${tier.ring}`}
        />
      </svg>
      <span className={`absolute font-semibold tabular-nums tracking-tight ${tier.text}`} style={{ fontSize: size * 0.27 }}>
        {animate ? <CountUp value={score} /> : score}
        <span className="text-[0.55em] font-medium">%</span>
      </span>
    </div>
  );
}
