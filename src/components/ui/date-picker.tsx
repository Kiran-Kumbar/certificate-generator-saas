"use client";

/**
 * Themed date picker (replaces native <input type="date">).
 * Value in / out is "YYYY-MM-DD" ("" when empty), same as the native input,
 * so it drops into existing forms. The calendar follows the app's light/dark
 * theme because it uses the same palette classes as the rest of the UI.
 */
import * as React from "react";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { CalendarDays, ChevronLeft, ChevronRight, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { Portal } from "@/components/ui/kit";

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const WEEKDAYS = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];

type YMD = { y: number; m: number; d: number }; // m: 0-11

function parse(v?: string | null): YMD | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(v || "");
  if (!match) return null;
  const y = +match[1], m = +match[2] - 1, d = +match[3];
  if (m < 0 || m > 11 || d < 1 || d > 31) return null;
  return { y, m, d };
}
const pad = (n: number) => String(n).padStart(2, "0");
const toStr = ({ y, m, d }: YMD) => `${y}-${pad(m + 1)}-${pad(d)}`;
const daysIn = (y: number, m: number) => new Date(y, m + 1, 0).getDate();
const todayYMD = (): YMD => {
  const t = new Date();
  return { y: t.getFullYear(), m: t.getMonth(), d: t.getDate() };
};
/** Shift a date by n days, staying in local time. */
function addDays(a: YMD, n: number): YMD {
  const t = new Date(a.y, a.m, a.d + n);
  return { y: t.getFullYear(), m: t.getMonth(), d: t.getDate() };
}
function addMonths(a: YMD, n: number): YMD {
  const t = new Date(a.y, a.m + n, 1);
  return { y: t.getFullYear(), m: t.getMonth(), d: Math.min(a.d, daysIn(t.getFullYear(), t.getMonth())) };
}

export function formatPretty(v?: string | null) {
  const p = parse(v);
  return p ? `${pad(p.d)} ${MONTHS[p.m].slice(0, 3)} ${p.y}` : "";
}

export interface DatePickerProps {
  value: string;
  onChange: (value: string) => void;
  id?: string;
  min?: string;
  max?: string;
  placeholder?: string;
  invalid?: boolean;
  disabled?: boolean;
  /** "sm" for compact filter bars. */
  size?: "sm" | "md";
  clearable?: boolean;
  className?: string;
  "aria-label"?: string;
}

export function DatePicker({
  value,
  onChange,
  id,
  min,
  max,
  placeholder = "Pick a date",
  invalid,
  disabled,
  size = "md",
  clearable = true,
  className,
  ...rest
}: DatePickerProps) {
  const triggerRef = useRef<HTMLButtonElement>(null);
  const popRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [view, setView] = useState<"days" | "months" | "years">("days");
  const selected = parse(value);
  const minD = parse(min);
  const maxD = parse(max);
  const [cursor, setCursor] = useState<YMD>(() => selected || todayYMD());
  const [pos, setPos] = useState<{ top: number; left: number; above: boolean } | null>(null);

  const outOfRange = useCallback(
    (a: YMD) => (minD && toStr(a) < toStr(minD)) || (maxD && toStr(a) > toStr(maxD)),
    [minD, maxD]
  );

  const openPicker = () => {
    if (disabled) return;
    setCursor(selected || todayYMD());
    setView("days");
    setOpen(true);
  };
  const close = useCallback((refocus = true) => {
    setOpen(false);
    if (refocus) triggerRef.current?.focus();
  }, []);
  const pick = (a: YMD) => {
    if (outOfRange(a)) return;
    onChange(toStr(a));
    close();
  };

  // Position under (or above) the trigger; re-measure on scroll / resize.
  const place = useCallback(() => {
    const r = triggerRef.current?.getBoundingClientRect();
    if (!r) return;
    const W = 296, H = 352, gap = 6;
    const above = r.bottom + gap + H > window.innerHeight && r.top - gap - H > 0;
    const left = Math.max(8, Math.min(r.left, window.innerWidth - W - 8));
    setPos({ top: above ? r.top - gap - H : r.bottom + gap, left, above });
  }, []);
  useLayoutEffect(() => {
    if (!open) return;
    place();
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [open, place]);

  // Outside click closes.
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      const t = e.target as Node;
      if (popRef.current?.contains(t) || triggerRef.current?.contains(t)) return;
      close(false);
    };
    document.addEventListener("pointerdown", onDown, true);
    return () => document.removeEventListener("pointerdown", onDown, true);
  }, [open, close]);

  // Focus the active day whenever it moves.
  useEffect(() => {
    if (open && view === "days") {
      popRef.current?.querySelector<HTMLButtonElement>(`[data-day="${toStr(cursor)}"]`)?.focus({ preventScroll: true });
    }
  }, [open, view, cursor, pos]);

  const onKeyDown = (e: React.KeyboardEvent) => {
    const move: Record<string, () => YMD> = {
      ArrowLeft: () => addDays(cursor, -1),
      ArrowRight: () => addDays(cursor, 1),
      ArrowUp: () => addDays(cursor, -7),
      ArrowDown: () => addDays(cursor, 7),
      PageUp: () => addMonths(cursor, e.shiftKey ? -12 : -1),
      PageDown: () => addMonths(cursor, e.shiftKey ? 12 : 1),
      Home: () => ({ ...cursor, d: 1 }),
      End: () => ({ ...cursor, d: daysIn(cursor.y, cursor.m) }),
    };
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      if (view !== "days") setView("days");
      else close();
      return;
    }
    if (view === "days" && move[e.key]) {
      e.preventDefault();
      setCursor(move[e.key]());
    }
  };

  const grid = useMemo(() => {
    const first = new Date(cursor.y, cursor.m, 1).getDay();
    const start = addDays({ y: cursor.y, m: cursor.m, d: 1 }, -first);
    return Array.from({ length: 42 }, (_, i) => addDays(start, i));
  }, [cursor.y, cursor.m]);
  const today = todayYMD();
  const todayStr = toStr(today);
  const selStr = selected ? toStr(selected) : "";
  const yearStart = cursor.y - (cursor.y % 12);

  const sm = size === "sm";

  return (
    <>
      <div className={cn("relative", className)}>
        <button
          ref={triggerRef}
          id={id}
          type="button"
          disabled={disabled}
          onClick={() => (open ? close() : openPicker())}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown" && !open) {
              e.preventDefault();
              openPicker();
            }
          }}
          aria-haspopup="dialog"
          aria-expanded={open}
          aria-label={rest["aria-label"]}
          className={cn(
            "group w-full inline-flex items-center gap-2 rounded-[10px] border bg-white text-left shadow-xs transition-[border-color,box-shadow,background-color] focus:outline-none focus-visible:border-sky-500 focus-visible:ring-4 focus-visible:ring-sky-500/15 disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-500 dark:bg-slate-50",
            sm ? "h-8 pl-2.5 pr-2 text-xs" : "h-10 pl-3 pr-2.5 text-sm",
            open ? "border-sky-500 ring-4 ring-sky-500/15" : invalid ? "border-rose-400" : "border-slate-200 hover:border-slate-300",
            clearable && value && "pr-8"
          )}
        >
          <CalendarDays size={sm ? 14 : 16} className={cn("shrink-0 transition-colors", open ? "text-sky-600" : "text-slate-400 group-hover:text-sky-600")} />
          <span className={cn("flex-1 truncate tabular-nums", value ? "text-slate-900" : "text-slate-400")}>
            {value ? formatPretty(value) || value : placeholder}
          </span>
        </button>
        {clearable && value && !disabled && (
          <button
            type="button"
            onClick={() => onChange("")}
            aria-label="Clear date"
            className={cn(
              "absolute top-1/2 -translate-y-1/2 inline-flex items-center justify-center rounded-full text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700",
              sm ? "right-1.5 h-5 w-5" : "right-2 h-6 w-6"
            )}
          >
            <X size={sm ? 12 : 13} />
          </button>
        )}
      </div>

      {open && pos && (
        <Portal>
          <div
            ref={popRef}
            role="dialog"
            aria-label="Choose date"
            onKeyDown={onKeyDown}
            onClick={(e) => e.stopPropagation()}
            style={{ top: pos.top, left: pos.left, width: 296 }}
            className={cn(
              "fixed z-[95] rounded-[16px] border border-slate-200/80 bg-white/95 p-3 backdrop-blur-2xl animate-pop",
              "shadow-[0_24px_60px_-20px_rgb(15_23_42/0.35),0_2px_6px_-2px_rgb(15_23_42/0.12)]",
              "dark:border-[#fff]/10 dark:bg-[var(--card-elevated)] dark:shadow-[inset_0_1px_0_0_rgb(255_255_255/0.06),0_30px_70px_-20px_rgb(0_0_0/0.9)]",
              pos.above ? "origin-bottom" : "origin-top"
            )}
          >
            {/* Header */}
            <div className="mb-2 flex items-center justify-between">
              <button
                type="button"
                onClick={() => setView(view === "days" ? "months" : view === "months" ? "years" : "days")}
                className="inline-flex items-center gap-1 rounded-[8px] px-2 py-1 text-[14px] font-semibold tracking-tight text-slate-900 transition-colors hover:bg-slate-100"
              >
                {view === "years" ? `${yearStart} – ${yearStart + 11}` : view === "months" ? cursor.y : `${MONTHS[cursor.m]} ${cursor.y}`}
                <ChevronRight size={14} className={cn("text-sky-600 transition-transform duration-200", view !== "days" && "rotate-90")} />
              </button>
              <div className="flex items-center gap-0.5">
                {[-1, 1].map((dir) => (
                  <button
                    key={dir}
                    type="button"
                    aria-label={dir < 0 ? "Previous" : "Next"}
                    onClick={() =>
                      setCursor(
                        view === "days" ? addMonths(cursor, dir) : view === "months" ? addMonths(cursor, dir * 12) : addMonths(cursor, dir * 144)
                      )
                    }
                    className="inline-flex h-7 w-7 items-center justify-center rounded-full text-sky-600 transition-colors hover:bg-sky-50"
                  >
                    {dir < 0 ? <ChevronLeft size={16} /> : <ChevronRight size={16} />}
                  </button>
                ))}
              </div>
            </div>

            {view === "days" && (
              <div key={`${cursor.y}-${cursor.m}`} className="animate-fade-in">
                <div className="mb-1 grid grid-cols-7 text-center text-[10.5px] font-semibold uppercase tracking-wide text-slate-400">
                  {WEEKDAYS.map((w) => (
                    <div key={w} className="py-1">
                      {w}
                    </div>
                  ))}
                </div>
                <div className="grid grid-cols-7 gap-y-0.5" role="grid">
                  {grid.map((a) => {
                    const s = toStr(a);
                    const inMonth = a.m === cursor.m;
                    const isSel = s === selStr;
                    const isToday = s === todayStr;
                    const isCursor = s === toStr(cursor);
                    const off = !!outOfRange(a);
                    return (
                      <button
                        key={s}
                        type="button"
                        data-day={s}
                        tabIndex={isCursor ? 0 : -1}
                        disabled={off}
                        onClick={() => pick(a)}
                        aria-pressed={isSel}
                        aria-label={`${a.d} ${MONTHS[a.m]} ${a.y}`}
                        className={cn(
                          "mx-auto inline-flex h-9 w-9 items-center justify-center rounded-full text-[13px] tabular-nums transition-[background-color,color,transform] duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/60 active:scale-90",
                          isSel
                            ? "bg-sky-600 font-semibold text-white shadow-[0_6px_16px_-6px_var(--primary-glow,rgb(14_165_233/0.6))] hover:bg-sky-600"
                            : isToday
                              ? "font-semibold text-sky-600 hover:bg-sky-50"
                              : inMonth
                                ? "text-slate-800 hover:bg-slate-100"
                                : "text-slate-300 hover:bg-slate-50",
                          off && "cursor-not-allowed opacity-30 hover:bg-transparent"
                        )}
                      >
                        {a.d}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {view === "months" && (
              <div className="grid grid-cols-3 gap-1.5 py-1 animate-fade-in">
                {MONTHS.map((name, m) => {
                  const active = selected && selected.y === cursor.y && selected.m === m;
                  return (
                    <button
                      key={name}
                      type="button"
                      onClick={() => {
                        setCursor({ y: cursor.y, m, d: Math.min(cursor.d, daysIn(cursor.y, m)) });
                        setView("days");
                      }}
                      className={cn(
                        "h-11 rounded-[10px] text-[13px] font-medium transition-colors",
                        active ? "bg-sky-600 text-white" : m === cursor.m ? "bg-sky-50 text-sky-700" : "text-slate-700 hover:bg-slate-100"
                      )}
                    >
                      {name.slice(0, 3)}
                    </button>
                  );
                })}
              </div>
            )}

            {view === "years" && (
              <div className="grid grid-cols-3 gap-1.5 py-1 animate-fade-in">
                {Array.from({ length: 12 }, (_, i) => yearStart + i).map((y) => (
                  <button
                    key={y}
                    type="button"
                    onClick={() => {
                      setCursor({ y, m: cursor.m, d: Math.min(cursor.d, daysIn(y, cursor.m)) });
                      setView("months");
                    }}
                    className={cn(
                      "h-11 rounded-[10px] text-[13px] font-medium tabular-nums transition-colors",
                      selected?.y === y ? "bg-sky-600 text-white" : y === cursor.y ? "bg-sky-50 text-sky-700" : "text-slate-700 hover:bg-slate-100"
                    )}
                  >
                    {y}
                  </button>
                ))}
              </div>
            )}

            {/* Footer */}
            <div className="mt-2 flex items-center justify-between border-t border-slate-200/70 pt-2">
              <button
                type="button"
                onClick={() => (view === "days" ? pick(today) : (setCursor(today), setView("days")))}
                disabled={view === "days" && !!outOfRange(today)}
                className="rounded-[8px] px-2.5 py-1 text-[12.5px] font-semibold text-sky-600 transition-colors hover:bg-sky-50 disabled:opacity-40"
              >
                Today
              </button>
              {clearable && value && (
                <button
                  type="button"
                  onClick={() => {
                    onChange("");
                    close();
                  }}
                  className="rounded-[8px] px-2.5 py-1 text-[12.5px] font-medium text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-800"
                >
                  Clear
                </button>
              )}
            </div>
          </div>
        </Portal>
      )}
    </>
  );
}
