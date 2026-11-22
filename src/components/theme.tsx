"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Monitor, Moon, Sun } from "lucide-react";

import { DEFAULT_THEME, THEME_STORAGE_KEY, type ThemeChoice } from "@/lib/theme-script";

export type { ThemeChoice };

function readChoice(): ThemeChoice {
  try {
    const v = localStorage.getItem(THEME_STORAGE_KEY);
    if (v === "light" || v === "dark" || v === "system") return v;
  } catch {
    /* storage blocked */
  }
  return DEFAULT_THEME;
}

function systemDark(): boolean {
  return typeof window !== "undefined" && window.matchMedia("(prefers-color-scheme: dark)").matches;
}

function applyTheme(choice: ThemeChoice, animate: boolean) {
  const root = document.documentElement;
  const dark = choice === "dark" || (choice === "system" && systemDark());
  if (animate) {
    root.classList.add("theme-transition");
    window.setTimeout(() => root.classList.remove("theme-transition"), 400);
  }
  root.classList.toggle("dark", dark);
  root.style.colorScheme = dark ? "dark" : "light";
}

/* A tiny store so every toggle on the page stays in sync. */
const listeners = new Set<() => void>();
function subscribe(cb: () => void) {
  listeners.add(cb);
  const onStorage = (e: StorageEvent) => {
    if (e.key === THEME_STORAGE_KEY) {
      applyTheme(readChoice(), false);
      cb();
    }
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(cb);
    window.removeEventListener("storage", onStorage);
  };
}

export function useTheme() {
  const choice = useSyncExternalStore<ThemeChoice>(subscribe, readChoice, () => DEFAULT_THEME);
  const [resolvedDark, setResolvedDark] = useState(true);

  useEffect(() => {
    const sync = () => setResolvedDark(document.documentElement.classList.contains("dark"));
    sync();
    const mo = new MutationObserver(sync);
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = () => {
      if (readChoice() === "system") applyTheme("system", true);
    };
    mq.addEventListener("change", onChange);
    return () => {
      mo.disconnect();
      mq.removeEventListener("change", onChange);
    };
  }, []);

  const setTheme = useCallback((next: ThemeChoice) => {
    try {
      localStorage.setItem(THEME_STORAGE_KEY, next);
    } catch {
      /* storage blocked: still apply for this page */
    }
    applyTheme(next, true);
    listeners.forEach((l) => l());
  }, []);

  return { theme: choice, isDark: resolvedDark, setTheme };
}

/** Compact sun/moon switch. Click toggles light/dark; long menu not needed. */
export function ThemeToggle({ className = "" }: { className?: string }) {
  const { isDark, setTheme } = useTheme();
  return (
    <button
      type="button"
      onClick={() => setTheme(isDark ? "light" : "dark")}
      aria-label={isDark ? "Switch to light theme" : "Switch to dark theme"}
      title={isDark ? "Light theme" : "Dark theme"}
      className={`group relative inline-flex h-9 w-9 items-center justify-center overflow-hidden rounded-full text-slate-500 ring-1 ring-slate-200 transition-all hover:text-slate-900 hover:ring-slate-300 active:scale-95 ${className}`}
    >
      <Sun
        size={16}
        className={`absolute transition-all duration-500 ease-[cubic-bezier(0.32,0.72,0,1)] ${
          isDark ? "rotate-90 scale-0 opacity-0" : "rotate-0 scale-100 opacity-100"
        }`}
      />
      <Moon
        size={16}
        className={`absolute transition-all duration-500 ease-[cubic-bezier(0.32,0.72,0,1)] ${
          isDark ? "rotate-0 scale-100 opacity-100" : "-rotate-90 scale-0 opacity-0"
        }`}
      />
    </button>
  );
}

/** Three-way segmented picker (Light / Dark / System) for settings screens. */
export function ThemePicker() {
  const { theme, setTheme } = useTheme();
  const opts: { value: ThemeChoice; label: string; icon: typeof Sun }[] = [
    { value: "light", label: "Light", icon: Sun },
    { value: "dark", label: "Dark", icon: Moon },
    { value: "system", label: "System", icon: Monitor },
  ];
  return (
    <div role="radiogroup" aria-label="Theme" className="inline-flex rounded-[10px] bg-slate-100 p-1 ring-1 ring-slate-200">
      {opts.map(({ value, label, icon: Icon }) => (
        <button
          key={value}
          type="button"
          role="radio"
          aria-checked={theme === value}
          onClick={() => setTheme(value)}
          className={`inline-flex items-center gap-1.5 rounded-[8px] px-3 py-1.5 text-[13px] font-medium transition-all ${
            theme === value ? "bg-white text-slate-900 shadow-sm ring-1 ring-slate-200" : "text-slate-500 hover:text-slate-800"
          }`}
        >
          <Icon size={14} />
          {label}
        </button>
      ))}
    </div>
  );
}

/**
 * Scroll-reveal: mount once per page. Every element with `data-reveal` fades up as it enters
 * the viewport. Optional `style={{"--reveal-delay": "120ms"}}` staggers items.
 */
export function RevealObserver() {
  const seen = useRef(new WeakSet<Element>());
  useEffect(() => {
    if (!("IntersectionObserver" in window)) {
      document.querySelectorAll("[data-reveal]").forEach((el) => el.setAttribute("data-reveal", "in"));
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (e.isIntersecting) {
            e.target.setAttribute("data-reveal", "in");
            io.unobserve(e.target);
          }
        }
      },
      { rootMargin: "0px 0px -8% 0px", threshold: 0.08 }
    );
    const scan = () =>
      document.querySelectorAll("[data-reveal]:not([data-reveal='in'])").forEach((el) => {
        if (!seen.current.has(el)) {
          seen.current.add(el);
          io.observe(el);
        }
      });
    scan();
    const mo = new MutationObserver(scan);
    mo.observe(document.body, { childList: true, subtree: true });
    return () => {
      io.disconnect();
      mo.disconnect();
    };
  }, []);
  return null;
}
