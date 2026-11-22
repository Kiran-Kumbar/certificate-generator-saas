"use client";

import { useRef } from "react";

/**
 * Feeds the pointer position to every `.oq-spot` card inside it as `--mx` / `--my`, so the
 * card's glow and glowing hairline follow the cursor. One listener per group, rAF-throttled,
 * no React re-renders.
 */
export function Spotlight({
  children,
  className = "",
}: {
  children: React.ReactNode;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const frame = useRef(0);

  function onPointerMove(e: React.PointerEvent<HTMLDivElement>) {
    if (e.pointerType === "touch") return;
    const { clientX, clientY } = e;
    cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(() => {
      const root = ref.current;
      if (!root) return;
      root.querySelectorAll<HTMLElement>(".oq-spot").forEach((el) => {
        const r = el.getBoundingClientRect();
        el.style.setProperty("--mx", `${clientX - r.left}px`);
        el.style.setProperty("--my", `${clientY - r.top}px`);
      });
    });
  }

  return (
    <div ref={ref} onPointerMove={onPointerMove} className={className}>
      {children}
    </div>
  );
}
