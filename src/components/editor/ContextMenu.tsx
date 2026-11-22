"use client";

import { useCallback, useEffect, useRef } from "react";
import { Portal } from "@/components/ui/kit";

export type ContextMenuEntry =
  | {
      type?: "item";
      label: string;
      icon?: React.ReactNode;
      shortcut?: string;
      onSelect: () => void;
      disabled?: boolean;
      danger?: boolean;
    }
  | { type: "separator" }
  | { type: "custom"; key: string; render: (close: () => void) => React.ReactNode };

/** Right-click menu rendered in a portal at viewport coordinates, kept inside the window. */
export function ContextMenu({
  x,
  y,
  items,
  onClose,
}: {
  x: number;
  y: number;
  items: ContextMenuEntry[];
  onClose: () => void;
}) {
  const menuRef = useRef<HTMLDivElement | null>(null);
  const closeRef = useRef(onClose);
  useEffect(() => {
    closeRef.current = onClose;
  });

  // Position synchronously on mount (no state): flip / clamp so the menu never leaves the viewport.
  const attach = useCallback(
    (node: HTMLDivElement | null) => {
      menuRef.current = node;
      if (!node) return;
      const w = node.offsetWidth;
      const h = node.offsetHeight;
      const left = x + w + 8 > window.innerWidth ? Math.max(8, x - w) : x;
      const top = y + h + 8 > window.innerHeight ? Math.max(8, window.innerHeight - h - 8) : y;
      node.style.left = `${left}px`;
      node.style.top = `${top}px`;
      node.style.visibility = "visible";
      node.querySelector<HTMLButtonElement>("button:not(:disabled)")?.focus({ preventScroll: true });
    },
    [x, y]
  );

  useEffect(() => {
    const close = () => closeRef.current();
    const onDown = (e: PointerEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) close();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        close();
        return;
      }
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        const buttons = Array.from(
          menuRef.current?.querySelectorAll<HTMLButtonElement>("button:not(:disabled)") ?? []
        );
        if (buttons.length === 0) return;
        e.preventDefault();
        const i = buttons.indexOf(document.activeElement as HTMLButtonElement);
        const next = e.key === "ArrowDown" ? (i + 1) % buttons.length : (i - 1 + buttons.length) % buttons.length;
        buttons[next].focus();
      }
    };
    document.addEventListener("pointerdown", onDown, true);
    document.addEventListener("keydown", onKey, true);
    window.addEventListener("blur", close);
    window.addEventListener("resize", close);
    window.addEventListener("wheel", close, { passive: true });
    return () => {
      document.removeEventListener("pointerdown", onDown, true);
      document.removeEventListener("keydown", onKey, true);
      window.removeEventListener("blur", close);
      window.removeEventListener("resize", close);
      window.removeEventListener("wheel", close);
    };
  }, []);

  return (
    <Portal>
      <div
        ref={attach}
        role="menu"
        onContextMenu={(e) => e.preventDefault()}
        style={{ left: x, top: y, visibility: "hidden" }}
        className="glass-card fixed z-[90] w-60 rounded-[12px] border border-slate-200/90 bg-white/90 p-1 text-xs shadow-[0_18px_50px_-12px_rgb(15_23_42/0.35)] animate-pop"
      >
        {items.map((item, i) => {
          if (item.type === "separator") {
            return <div key={`sep-${i}`} role="separator" className="mx-2 my-1 h-px bg-slate-200/90" />;
          }
          if (item.type === "custom") {
            return <div key={item.key}>{item.render(onClose)}</div>;
          }
          return (
            <button
              key={item.label}
              type="button"
              role="menuitem"
              disabled={item.disabled}
              onClick={() => {
                onClose();
                item.onSelect();
              }}
              className={`flex h-8 w-full items-center gap-2.5 rounded-[8px] px-2 text-left font-medium outline-none transition-colors disabled:opacity-35 ${
                item.danger
                  ? "text-rose-600 hover:bg-rose-50 focus-visible:bg-rose-50"
                  : "text-slate-700 hover:bg-sky-600 hover:text-white focus-visible:bg-sky-600 focus-visible:text-white"
              }`}
            >
              <span className="flex w-4 shrink-0 justify-center opacity-80">{item.icon}</span>
              <span className="flex-1 truncate">{item.label}</span>
              {item.shortcut && <span className="font-mono text-[10px] opacity-60">{item.shortcut}</span>}
            </button>
          );
        })}
      </div>
    </Portal>
  );
}
