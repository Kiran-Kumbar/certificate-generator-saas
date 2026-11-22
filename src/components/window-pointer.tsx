"use client";

/**
 * macOS-style callout pointer: a small notch on the left edge of the page
 * window that points at the active sidebar item, like the label bubble above
 * a Dock icon. It glides to the new item on navigation and follows the sidebar
 * when it collapses or expands.
 */

import { useLayoutEffect, useState } from "react";

const W = 13; // notch depth (px outside the window edge)
const H = 34; // notch base height, including the fillets

// Pointing left, base on the window edge at x = W. The flanks leave the edge with
// concave fillets (tangent to the border, so there is no corner where they join),
// run at 45° and meet in a rounded tip, like a macOS popover arrow.
const M = H / 2;
const EDGE =
  `M ${W} 0 C ${W} 4.5, ${W - 1.2} 6.2, ${W - 3.4} 7.8 ` +
  `L 2.4 ${M - 1.9} Q 0 ${M}, 2.4 ${M + 1.9} ` +
  `L ${W - 3.4} ${H - 7.8} C ${W - 1.2} ${H - 6.2}, ${W} ${H - 4.5}, ${W} ${H}`;
// Same outline closed 2px inside the window, so the fill also hides the window's border under the base.
const FILL = `${EDGE} L ${W + 2} ${H} L ${W + 2} 0 Z`;

interface Pos {
  x: number; // window's left edge (viewport)
  y: number; // item centre (viewport)
}

function measure(panel: HTMLElement | null): Pos | null {
  if (!panel || !window.matchMedia("(min-width: 768px)").matches) return null;
  const link = document.querySelector<HTMLElement>('[data-desktop-nav] a[aria-current="page"]');
  if (!link) return null;
  const lr = link.getBoundingClientRect();
  // Layout box, not getBoundingClientRect(): the Genie open effect transforms the window.
  const op = (panel.offsetParent as HTMLElement | null)?.getBoundingClientRect() ?? { left: 0, top: 0 };
  const top = op.top + panel.offsetTop;
  const pr = { left: op.left + panel.offsetLeft, top, bottom: top + panel.offsetHeight };
  const y = lr.top + lr.height / 2;
  // Keep clear of the rounded corners and the window's header bar.
  const header = panel.querySelector("header")?.offsetHeight ?? 0;
  const min = pr.top + header + H / 2 + 6;
  const max = pr.bottom - 16 - H / 2;
  if (y < min - lr.height || y > max + lr.height) return null; // item scrolled out of view
  return { x: pr.left, y: Math.max(min, Math.min(y, max)) };
}

export function WindowPointer({
  panelRef,
  pathname,
  collapsed,
}: {
  panelRef: React.RefObject<HTMLElement | null>;
  pathname: string;
  collapsed: boolean;
}) {
  const [pos, setPos] = useState<Pos | null>(null);

  useLayoutEffect(() => {
    let raf = 0;
    const update = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => setPos(measure(panelRef.current)));
    };
    // First measure on a timer (rAF is paused in background tabs).
    const first = window.setTimeout(() => setPos(measure(panelRef.current)), 0);
    const ro = new ResizeObserver(update);
    const aside = document.querySelector("[data-desktop-nav]");
    if (aside) ro.observe(aside);
    if (panelRef.current) ro.observe(panelRef.current);
    const nav = aside?.querySelector("nav");
    nav?.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    return () => {
      window.clearTimeout(first);
      cancelAnimationFrame(raf);
      ro.disconnect();
      nav?.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, [panelRef, pathname, collapsed]);

  // Mounts in place (nothing to glide from), then glides between items.
  if (!pos) return null;

  return (
    <svg
      aria-hidden
      width={W + 2}
      height={H}
      viewBox={`0 0 ${W + 2} ${H}`}
      className="window-pointer pointer-events-none fixed z-[25] hidden overflow-visible md:block"
      style={{
        left: pos.x - W + 0.5,
        top: 0,
        transform: `translateY(${pos.y - H / 2}px)`,
        transition: "transform 0.38s cubic-bezier(0.32, 0.72, 0, 1)",
      }}
    >
      {/* Outer ring (dark theme: continues the window's 1px black outline around the notch). */}
      <path className="window-pointer-ring" d={EDGE} />
      {/* Fill also paints over the window's own border where the notch joins it. */}
      <path className="window-pointer-fill" d={FILL} />
      <path className="window-pointer-edge" d={EDGE} />
    </svg>
  );
}
