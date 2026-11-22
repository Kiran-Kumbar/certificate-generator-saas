"use client";

import { useRef, useState } from "react";

/* Small, Apple-style building blocks for the template editor chrome. */

const cx = (...parts: (string | false | null | undefined)[]) => parts.filter(Boolean).join(" ");

/* ----------------------------- Toolbar bits ----------------------------- */

export function ToolGroup({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <div
      className={cx(
        "flex shrink-0 items-center gap-0.5 rounded-[10px] border border-slate-200/80 bg-slate-100/70 p-0.5",
        className
      )}
    >
      {children}
    </div>
  );
}

export function ToolDivider() {
  return <div aria-hidden className="mx-1 h-6 w-px shrink-0 bg-slate-200" />;
}

export function ToolButton({
  label,
  shortcut,
  onClick,
  active,
  disabled,
  danger,
  children,
  className,
  keepFocus,
}: {
  label: string;
  shortcut?: string;
  onClick: () => void;
  active?: boolean;
  disabled?: boolean;
  danger?: boolean;
  children: React.ReactNode;
  className?: string;
  /** Don't steal focus / text selection (used by the B / I / U buttons for the rich text editor) */
  keepFocus?: boolean;
}) {
  return (
    <button
      type="button"
      title={shortcut ? `${label} (${shortcut})` : label}
      aria-label={label}
      aria-pressed={active === undefined ? undefined : active}
      disabled={disabled}
      onMouseDown={keepFocus ? (e) => e.preventDefault() : undefined}
      onClick={onClick}
      className={cx(
        "inline-flex h-7 min-w-7 items-center justify-center gap-1 rounded-[8px] px-1.5 text-xs font-medium transition-[background-color,color,box-shadow] duration-150 disabled:pointer-events-none disabled:opacity-35",
        active
          ? "bg-white text-sky-700 shadow-xs ring-1 ring-slate-200"
          : danger
          ? "text-rose-600 hover:bg-rose-50"
          : "text-slate-600 hover:bg-white hover:text-slate-900 hover:shadow-xs",
        className
      )}
    >
      {children}
    </button>
  );
}

export function Segmented<T extends string>({
  value,
  options,
  onChange,
  size = "sm",
  className,
}: {
  value: T;
  options: { value: T; label: React.ReactNode; title?: string }[];
  onChange: (value: T) => void;
  size?: "sm" | "md";
  className?: string;
}) {
  return (
    <div
      role="radiogroup"
      className={cx(
        "inline-flex shrink-0 items-center gap-0.5 rounded-[10px] border border-slate-200/80 bg-slate-100/70 p-0.5",
        className
      )}
    >
      {options.map((o) => {
        const on = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={on}
            title={o.title}
            onClick={() => onChange(o.value)}
            className={cx(
              "inline-flex flex-1 items-center justify-center gap-1.5 rounded-[8px] font-semibold transition-[background-color,color,box-shadow] duration-200 ease-[var(--ease-apple)]",
              size === "sm" ? "h-7 px-2.5 text-[11px]" : "h-8 px-3 text-xs",
              on ? "bg-white text-slate-900 shadow-xs ring-1 ring-slate-200" : "text-slate-500 hover:text-slate-900"
            )}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

/* ---------------------------- Inspector bits ---------------------------- */

export function InspectorSection({
  title,
  action,
  children,
}: {
  title: string;
  action?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className="space-y-2 border-t border-slate-200/80 pt-3 first:border-t-0 first:pt-0">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">{title}</h3>
        {action}
      </div>
      {children}
    </section>
  );
}

export const fieldClass =
  "h-8 w-full rounded-[10px] border border-slate-200 bg-slate-50 px-2.5 text-xs text-slate-900 transition-colors focus:border-sky-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-sky-500/20 disabled:opacity-50";

export function FieldLabel({ children }: { children: React.ReactNode }) {
  return <span className="mb-1 block text-[10px] font-medium text-slate-500">{children}</span>;
}

function formatNumber(n: number, precision: number) {
  if (!Number.isFinite(n)) return "";
  const f = Number(n.toFixed(precision));
  return String(f);
}

/**
 * Numeric field: type freely (applies live), ↑ / ↓ step (Shift ×10), drag the label to scrub,
 * Enter / Esc to leave the field.
 */
export function NumberField({
  label,
  value,
  onChange,
  step = 1,
  min,
  max,
  precision = 0,
  disabled,
  suffix,
  title,
}: {
  label: string;
  value: number;
  onChange: (value: number) => void;
  step?: number;
  min?: number;
  max?: number;
  precision?: number;
  disabled?: boolean;
  suffix?: string;
  title?: string;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const clamp = (n: number) => {
    let v = n;
    if (min !== undefined) v = Math.max(min, v);
    if (max !== undefined) v = Math.min(max, v);
    return Number(v.toFixed(Math.max(precision, 2)));
  };
  const current = () => {
    const parsed = draft === null ? NaN : parseFloat(draft);
    return Number.isFinite(parsed) ? parsed : value;
  };

  const startScrub = (e: React.PointerEvent) => {
    if (disabled || e.button !== 0) return;
    e.preventDefault();
    const startX = e.clientX;
    const startValue = value;
    let moved = false;
    const onMove = (ev: PointerEvent) => {
      const dx = ev.clientX - startX;
      if (!moved && Math.abs(dx) < 2) return;
      moved = true;
      const factor = ev.shiftKey ? 10 : ev.altKey ? 0.1 : 1;
      onChange(clamp(startValue + Math.round(dx / 2) * step * factor));
    };
    const onUp = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      document.body.style.cursor = "";
      if (!moved) inputRef.current?.focus();
    };
    document.body.style.cursor = "ew-resize";
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  };

  return (
    <label className="block min-w-0" title={title}>
      <span
        onPointerDown={startScrub}
        className={cx(
          "mb-1 block select-none text-[10px] font-medium text-slate-500",
          !disabled && "cursor-ew-resize hover:text-slate-800"
        )}
      >
        {label}
      </span>
      <span className="relative block">
        <input
          ref={inputRef}
          type="text"
          inputMode="decimal"
          disabled={disabled}
          value={draft ?? formatNumber(value, precision)}
          onFocus={(e) => {
            setDraft(formatNumber(value, precision));
            e.currentTarget.select();
          }}
          onChange={(e) => {
            setDraft(e.target.value);
            const n = parseFloat(e.target.value);
            if (Number.isFinite(n)) onChange(clamp(n));
          }}
          onBlur={() => setDraft(null)}
          onKeyDown={(e) => {
            if (e.key === "ArrowUp" || e.key === "ArrowDown") {
              e.preventDefault();
              const factor = e.shiftKey ? 10 : e.altKey ? 0.1 : 1;
              const next = clamp(current() + (e.key === "ArrowUp" ? 1 : -1) * step * factor);
              onChange(next);
              setDraft(formatNumber(next, Math.max(precision, e.altKey ? 1 : 0)));
            } else if (e.key === "Enter" || e.key === "Escape") {
              e.preventDefault();
              e.currentTarget.blur();
            }
          }}
          className={cx(fieldClass, "font-mono tabular-nums", suffix && "pr-7")}
        />
        {suffix && (
          <span className="pointer-events-none absolute inset-y-0 right-2.5 flex items-center text-[10px] text-slate-400">
            {suffix}
          </span>
        )}
      </span>
    </label>
  );
}

const HEX_RE = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i;

export function normalizeHex(input: string): string | null {
  const m = input.trim().match(HEX_RE);
  if (!m) return null;
  let hex = m[1].toLowerCase();
  if (hex.length === 3) hex = hex.split("").map((c) => c + c).join("");
  return `#${hex}`;
}

/** Colour swatch (native picker) + editable hex value. */
export function ColorField({
  label,
  value,
  onChange,
  onPickerMouseDown,
  swatches,
  disabled,
}: {
  label?: string;
  value: string;
  onChange: (hex: string, source: "picker" | "hex" | "swatch") => void;
  onPickerMouseDown?: () => void;
  swatches?: { name: string; value: string }[];
  disabled?: boolean;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const hex = normalizeHex(value) || "#000000";
  return (
    <div className="min-w-0">
      {label && <FieldLabel>{label}</FieldLabel>}
      <div
        className={cx(
          "flex h-8 items-center gap-2 rounded-[10px] border border-slate-200 bg-slate-50 pl-1 pr-2 focus-within:border-sky-500 focus-within:bg-white focus-within:ring-2 focus-within:ring-sky-500/20",
          disabled && "opacity-50"
        )}
      >
        <span
          className="relative h-6 w-6 shrink-0 overflow-hidden rounded-[7px] shadow-[inset_0_0_0_1px_rgb(0_0_0/0.12)]"
          style={{ backgroundColor: hex }}
        >
          <input
            type="color"
            value={hex}
            disabled={disabled}
            aria-label={label ? `${label} colour picker` : "Colour picker"}
            onMouseDown={onPickerMouseDown}
            onChange={(e) => onChange(e.target.value, "picker")}
            className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
          />
        </span>
        <span className="text-[11px] text-slate-400">#</span>
        <input
          type="text"
          spellCheck={false}
          disabled={disabled}
          aria-label={label ? `${label} hex value` : "Hex value"}
          value={draft ?? hex.slice(1).toUpperCase()}
          onFocus={(e) => {
            setDraft(hex.slice(1).toUpperCase());
            e.currentTarget.select();
          }}
          onChange={(e) => {
            const text = e.target.value.replace(/[^0-9a-f#]/gi, "").slice(0, 7);
            setDraft(text);
            const next = text.replace("#", "").length === 6 ? normalizeHex(text) : null;
            if (next) onChange(next, "hex");
          }}
          onBlur={() => {
            const next = draft !== null ? normalizeHex(draft) : null;
            if (next && next !== hex) onChange(next, "hex");
            setDraft(null);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === "Escape") {
              e.preventDefault();
              e.currentTarget.blur();
            }
          }}
          className="min-w-0 flex-1 bg-transparent font-mono text-xs uppercase text-slate-900 focus:outline-none"
        />
      </div>
      {swatches && swatches.length > 0 && (
        <div className="mt-1.5 flex flex-wrap gap-1">
          {swatches.map((s) => (
            <button
              key={s.value}
              type="button"
              title={s.name}
              aria-label={s.name}
              disabled={disabled}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => onChange(s.value, "swatch")}
              style={{ backgroundColor: s.value }}
              className={cx(
                "h-5 w-5 rounded-full shadow-[inset_0_0_0_1px_rgb(0_0_0/0.14)] transition-transform hover:scale-110",
                s.value.toLowerCase() === hex && "ring-2 ring-sky-500 ring-offset-1"
              )}
            />
          ))}
        </div>
      )}
    </div>
  );
}

/** Compact − [value] + stepper for toolbars. Type freely, ↑ / ↓ step (Shift ×10). */
export function StepperField({
  label,
  value,
  onChange,
  step = 1,
  min,
  max,
  precision = 1,
  disabled,
}: {
  label: string;
  value: number;
  onChange: (value: number) => void;
  step?: number;
  min?: number;
  max?: number;
  precision?: number;
  disabled?: boolean;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const clamp = (n: number) => {
    let v = n;
    if (min !== undefined) v = Math.max(min, v);
    if (max !== undefined) v = Math.min(max, v);
    return Number(v.toFixed(precision));
  };
  const bump = (dir: 1 | -1, factor = 1) => onChange(clamp(value + dir * step * factor));
  const btn =
    "inline-flex h-7 w-6 items-center justify-center rounded-[8px] text-slate-500 transition-colors hover:bg-white hover:text-slate-900 disabled:opacity-35";
  return (
    <div
      className="flex shrink-0 items-center rounded-[10px] border border-slate-200/80 bg-slate-100/70 p-0.5"
      title={label}
    >
      <button type="button" aria-label={`Decrease ${label}`} disabled={disabled} onClick={() => bump(-1)} className={btn}>
        <span aria-hidden className="text-sm leading-none">−</span>
      </button>
      <input
        type="text"
        inputMode="decimal"
        aria-label={label}
        disabled={disabled}
        value={draft ?? formatNumber(value, precision)}
        onFocus={(e) => {
          setDraft(formatNumber(value, precision));
          e.currentTarget.select();
        }}
        onChange={(e) => {
          setDraft(e.target.value);
          const n = parseFloat(e.target.value);
          if (Number.isFinite(n) && n > 0) onChange(clamp(n));
        }}
        onBlur={() => setDraft(null)}
        onKeyDown={(e) => {
          if (e.key === "ArrowUp" || e.key === "ArrowDown") {
            e.preventDefault();
            const next = clamp(value + (e.key === "ArrowUp" ? 1 : -1) * step * (e.shiftKey ? 10 : 1));
            onChange(next);
            setDraft(formatNumber(next, precision));
          } else if (e.key === "Enter" || e.key === "Escape") {
            e.preventDefault();
            e.currentTarget.blur();
          }
        }}
        className="h-7 w-10 rounded-[7px] bg-transparent text-center font-mono text-xs font-semibold tabular-nums text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-sky-500/30"
      />
      <button type="button" aria-label={`Increase ${label}`} disabled={disabled} onClick={() => bump(1)} className={btn}>
        <span aria-hidden className="text-sm leading-none">+</span>
      </button>
    </div>
  );
}
