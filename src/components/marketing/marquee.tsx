"use client";

import { useState } from "react";
import { Pause, Play } from "lucide-react";

/** `icon` is a rendered element (components can't cross the server/client boundary). */
export type MarqueeItem = { icon: React.ReactNode; label: string };

/**
 * Infinite, CSS-only scrolling strip. The list is rendered twice for a seamless loop; only the
 * first copy is exposed to assistive tech. Pauses on hover/focus and has an explicit
 * pause control (WCAG 2.2.2). Reduced motion leaves it static (global rule).
 */
export function Marquee({ items, label }: { items: MarqueeItem[]; label: string }) {
  const [paused, setPaused] = useState(false);
  const [hover, setHover] = useState(false);

  const row = (copy: number) => (
    <ul
      aria-hidden={copy > 0 ? true : undefined}
      aria-label={copy === 0 ? label : undefined}
      className="flex shrink-0 items-center gap-3 pr-3"
    >
      {items.map(({ icon, label: text }) => (
        <li
          key={text}
          className="inline-flex shrink-0 items-center gap-2.5 whitespace-nowrap rounded-full border border-slate-900/[0.07] bg-white/70 px-4 py-2 text-sm font-medium text-slate-700 shadow-[0_1px_2px_rgb(15_23_42/0.04)] backdrop-blur dark:border-[#fff]/[0.07] dark:bg-[#fff]/[0.03] dark:text-slate-700"
        >
          <span aria-hidden="true" className="inline-flex text-sky-600 dark:text-[#5C9BFF] [&>svg]:h-4 [&>svg]:w-4">{icon}</span>
          {text}
        </li>
      ))}
    </ul>
  );

  return (
    <div
      className="relative flex items-center gap-3"
      onPointerEnter={() => setHover(true)}
      onPointerLeave={() => setHover(false)}
      onFocus={() => setHover(true)}
      onBlur={() => setHover(false)}
    >
      <div className="oq-fade-x min-w-0 flex-1 overflow-hidden">
        <div className="oq-marquee flex w-max" data-paused={paused || hover ? "true" : "false"}>
          {row(0)}
          {row(1)}
        </div>
      </div>
      <button
        type="button"
        onClick={() => setPaused((p) => !p)}
        aria-pressed={paused}
        aria-label={paused ? "Play scrolling list" : "Pause scrolling list"}
        className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-slate-500 ring-1 ring-slate-900/10 transition-colors hover:text-slate-900 dark:ring-[#fff]/10"
      >
        {paused ? (
          <Play aria-hidden="true" className="h-3.5 w-3.5" />
        ) : (
          <Pause aria-hidden="true" className="h-3.5 w-3.5" />
        )}
      </button>
    </div>
  );
}
