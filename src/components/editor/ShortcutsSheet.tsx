"use client";

import { useEffect, useRef } from "react";
import { Keyboard, X } from "lucide-react";
import { Portal } from "@/components/ui/kit";

const GROUPS: { title: string; items: [string, string[]][] }[] = [
  {
    title: "Edit",
    items: [
      ["Undo", ["Mod", "Z"]],
      ["Redo", ["Mod", "Shift", "Z"]],
      ["Redo (alt)", ["Ctrl", "Y"]],
      ["Copy element", ["Mod", "C"]],
      ["Cut element", ["Mod", "X"]],
      ["Paste element", ["Mod", "V"]],
      ["Duplicate", ["Mod", "D"]],
      ["Delete", ["Del / ⌫"]],
      ["Save template", ["Mod", "S"]],
    ],
  },
  {
    title: "Move & arrange",
    items: [
      ["Nudge 1 pt", ["←↑→↓"]],
      ["Nudge 10 pt", ["Shift", "←↑→↓"]],
      ["Bring forward", ["Mod", "]"]],
      ["Send backward", ["Mod", "["]],
      ["Bring to front", ["Mod", "Shift", "]"]],
      ["Send to back", ["Mod", "Shift", "["]],
      ["Lock / unlock", ["Mod", "Shift", "L"]],
    ],
  },
  {
    title: "Select & view",
    items: [
      ["Next / previous element", ["Tab", "Shift Tab"]],
      ["Deselect", ["Esc"]],
      ["Zoom in", ["Mod", "+"]],
      ["Zoom out", ["Mod", "−"]],
      ["Zoom to fit", ["Mod", "0"]],
      ["Zoom to 100%", ["Mod", "1"]],
      ["Zoom with wheel", ["Mod", "Scroll"]],
      ["Shortcuts", ["?"]],
    ],
  },
  {
    title: "While dragging",
    items: [
      ["Disable snapping", ["Alt"]],
      ["Lock to one axis", ["Shift"]],
      ["Keep proportions (corner)", ["Shift"]],
    ],
  },
];

function isMacPlatform() {
  return typeof navigator !== "undefined" && /Mac|iPhone|iPad/i.test(navigator.platform || navigator.userAgent);
}

export function ShortcutsSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const closeRef = useRef(onClose);
  useEffect(() => {
    closeRef.current = onClose;
  });
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" || e.key === "?") {
        e.preventDefault();
        e.stopPropagation();
        closeRef.current();
      }
    };
    document.addEventListener("keydown", onKey, true);
    return () => document.removeEventListener("keydown", onKey, true);
  }, [open]);

  if (!open) return null;
  const mac = isMacPlatform();
  const label = (k: string) => (k === "Mod" ? (mac ? "⌘" : "Ctrl") : k === "Alt" && mac ? "⌥" : k);

  return (
    <Portal>
      <div
        className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-900/30 p-4 backdrop-blur-sm animate-in fade-in"
        onPointerDown={(e) => {
          if (e.target === e.currentTarget) onClose();
        }}
      >
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Keyboard shortcuts"
          className="glass-card max-h-[85vh] w-full max-w-3xl overflow-y-auto rounded-[20px] border border-slate-200/90 bg-white/95 p-6 shadow-2xl animate-pop"
        >
          <div className="mb-5 flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-base font-semibold tracking-tight text-slate-900">
              <span className="flex h-8 w-8 items-center justify-center rounded-[10px] bg-sky-50 text-sky-600">
                <Keyboard size={16} />
              </span>
              Keyboard shortcuts
            </h2>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              title="Close (Esc)"
              className="flex h-8 w-8 items-center justify-center rounded-[10px] text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900"
            >
              <X size={16} />
            </button>
          </div>
          <div className="grid gap-x-8 gap-y-6 sm:grid-cols-2">
            {GROUPS.map((g) => (
              <div key={g.title}>
                <h3 className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-500">{g.title}</h3>
                <ul className="divide-y divide-slate-100">
                  {g.items.map(([name, keys]) => (
                    <li key={name} className="flex items-center justify-between gap-3 py-1.5 text-xs">
                      <span className="text-slate-700">{name}</span>
                      <span className="flex shrink-0 items-center gap-1">
                        {keys.map((k) => (
                          <kbd
                            key={k}
                            className="min-w-6 rounded-[6px] border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-center font-mono text-[10px] font-semibold text-slate-700 shadow-[0_1px_0_0_rgb(15_23_42/0.08)]"
                          >
                            {label(k)}
                          </kbd>
                        ))}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      </div>
    </Portal>
  );
}
