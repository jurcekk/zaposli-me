"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

/** Scales an A4-wide page (595pt) down to the width of its container, so the preview is never cut off. */
export function FitWidth({ children, max = 0.9 }: { children: ReactNode; max?: number }) {
  const box = useRef<HTMLDivElement>(null);
  const [zoom, setZoom] = useState(0.6);
  useEffect(() => {
    const element = box.current;
    if (!element) return;
    const page = (595 * 96) / 72; // 595pt in CSS pixels
    const observer = new ResizeObserver(([entry]) => setZoom(Math.min(max, entry.contentRect.width / page)));
    observer.observe(element);
    return () => observer.disconnect();
  }, [max]);
  return (
    <div ref={box}>
      <div className="mx-auto w-[595pt] rounded-sm shadow-2xl shadow-black/50 ring-1 ring-white/10" style={{ zoom }}>
        {children}
      </div>
    </div>
  );
}
