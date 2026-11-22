"use client";

/**
 * Shared UI primitives. Follows Apple HIG basics: 44px minimum touch targets on mobile,
 * one clear primary action per view, 4/8pt spacing rhythm, restrained colour, and motion
 * that respects reduced-motion (handled globally).
 */
import * as React from "react";
import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Check, Copy, Loader2, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { initialsOf } from "@/lib/brand";
import { SearchableSelect, type SearchableSelectProps, type SelectOption } from "@/components/ui/searchable-select";

/* ------------------------------- Button ------------------------------- */

type ButtonVariant = "primary" | "secondary" | "ghost" | "danger" | "subtle";
type ButtonSize = "sm" | "md" | "lg";

const buttonBase =
  "inline-flex items-center justify-center gap-2 font-medium rounded-[10px] transition-[background-color,box-shadow,color,transform] duration-150 select-none whitespace-nowrap active:scale-[0.98] disabled:opacity-50 disabled:active:scale-100";
const buttonVariants: Record<ButtonVariant, string> = {
  primary:
    "bg-gradient-to-b from-sky-500 to-sky-600 text-white ring-1 ring-inset ring-[#fff]/15 shadow-[0_6px_18px_-8px_var(--primary-glow)] hover:brightness-110 hover:shadow-[0_10px_28px_-8px_var(--primary-glow)]",
  secondary:
    "bg-white text-slate-800 border border-slate-200 hover:bg-slate-50 hover:border-slate-300 shadow-xs dark:bg-[#fff]/[0.05] dark:border-[#fff]/10 dark:hover:bg-[#fff]/[0.09] dark:hover:border-[#fff]/15 dark:backdrop-blur-xl dark:shadow-[inset_0_1px_0_0_rgb(255_255_255/0.05)]",
  ghost: "text-slate-600 hover:text-slate-900 hover:bg-slate-100",
  subtle: "bg-sky-50 text-sky-700 hover:bg-sky-100",
  danger: "bg-rose-600 text-white hover:bg-rose-700 shadow-[0_6px_18px_-8px_rgb(225_29_72/0.5)]",
};
const buttonSizes: Record<ButtonSize, string> = {
  sm: "h-8 px-3 text-xs",
  md: "h-10 px-4 text-sm",
  lg: "h-12 px-6 text-[15px]",
};

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  icon?: React.ReactNode;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = "primary", size = "md", loading, icon, className, children, disabled, type = "button", ...props },
  ref
) {
  return (
    <button
      ref={ref}
      type={type}
      disabled={disabled || loading}
      className={cn(buttonBase, buttonVariants[variant], buttonSizes[size], className)}
      {...props}
    >
      {loading ? <Loader2 size={size === "sm" ? 14 : 16} className="animate-spin" /> : icon}
      {children}
    </button>
  );
});

export function buttonClass(variant: ButtonVariant = "primary", size: ButtonSize = "md", className?: string) {
  return cn(buttonBase, buttonVariants[variant], buttonSizes[size], className);
}

/* -------------------------------- Card -------------------------------- */

export function Card({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        "glass-card rounded-[14px] border border-slate-200/80 shadow-xs dark:border-[#fff]/[0.08] dark:shadow-[inset_0_1px_0_0_rgb(255_255_255/0.05),0_10px_30px_-14px_rgb(0_0_0/0.7)]",
        className
      )}
      {...props}
    />
  );
}

export function CardHeader({
  title,
  description,
  action,
  className,
}: {
  title: React.ReactNode;
  description?: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex items-start justify-between gap-4 px-5 pt-5 pb-3", className)}>
      <div className="min-w-0">
        <h3 className="text-[15px] font-semibold text-slate-900 tracking-tight">{title}</h3>
        {description && <p className="mt-0.5 text-[13px] text-slate-500 leading-relaxed">{description}</p>}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}

/* ----------------------------- Page header ---------------------------- */

export function PageHeader({
  title,
  description,
  actions,
  eyebrow,
}: {
  title: React.ReactNode;
  description?: React.ReactNode;
  actions?: React.ReactNode;
  eyebrow?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between mb-6">
      <div className="min-w-0">
        {eyebrow && (
          <div className="mb-1.5 inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.1em] text-sky-700">
            <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-gradient-to-r from-sky-500 to-[var(--brand-accent)] shadow-[0_0_10px_var(--primary-glow)] animate-pulse-glow" />
            {eyebrow}
          </div>
        )}
        <h1 className="text-2xl sm:text-[30px] font-semibold tracking-tight text-slate-900 leading-tight">{title}</h1>
        {description && <p className="mt-1.5 max-w-2xl text-sm text-slate-500 leading-relaxed">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

/* -------------------------------- Badge ------------------------------- */

export type Tone = "sky" | "indigo" | "amber" | "teal" | "emerald" | "rose" | "slate" | "violet";
const toneClasses: Record<Tone, string> = {
  sky: "bg-sky-50 text-sky-700 ring-sky-200/70",
  indigo: "bg-indigo-50 text-indigo-700 ring-indigo-200/70",
  amber: "bg-amber-50 text-amber-800 ring-amber-200/70",
  teal: "bg-teal-50 text-teal-700 ring-teal-200/70",
  emerald: "bg-emerald-50 text-emerald-700 ring-emerald-200/70",
  rose: "bg-rose-50 text-rose-700 ring-rose-200/70",
  slate: "bg-slate-100 text-slate-600 ring-slate-200/80",
  violet: "bg-violet-50 text-violet-700 ring-violet-200/70",
};
const dotClasses: Record<Tone, string> = {
  sky: "bg-sky-500",
  indigo: "bg-indigo-500",
  amber: "bg-amber-500",
  teal: "bg-teal-500",
  emerald: "bg-emerald-500",
  rose: "bg-rose-500",
  slate: "bg-slate-400",
  violet: "bg-violet-500",
};

export function Badge({
  tone = "slate",
  dot,
  className,
  children,
}: {
  tone?: Tone;
  dot?: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ring-inset whitespace-nowrap",
        toneClasses[tone],
        className
      )}
    >
      {dot && <span className={cn("h-1.5 w-1.5 rounded-full", dotClasses[tone])} />}
      {children}
    </span>
  );
}

/* -------------------------------- Inputs ------------------------------ */

const controlBase =
  "w-full rounded-[10px] border border-slate-200 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 shadow-xs transition-[border-color,box-shadow,background-color] focus:border-sky-500 focus:outline-none focus:ring-4 focus:ring-sky-500/15 disabled:bg-slate-50 disabled:text-slate-500 dark:bg-slate-50 dark:focus:bg-white";

export const Input = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement> & { invalid?: boolean }>(
  function Input({ className, invalid, ...props }, ref) {
    return (
      <input
        ref={ref}
        className={cn(controlBase, "h-10", invalid && "border-rose-400 focus:border-rose-500 focus:ring-rose-500/12", className)}
        aria-invalid={invalid || undefined}
        {...props}
      />
    );
  }
);

export const Textarea = React.forwardRef<
  HTMLTextAreaElement,
  React.TextareaHTMLAttributes<HTMLTextAreaElement> & { invalid?: boolean }
>(function Textarea({ className, invalid, ...props }, ref) {
  return (
    <textarea
      ref={ref}
      className={cn(controlBase, "py-2.5 min-h-[88px] leading-relaxed", invalid && "border-rose-400", className)}
      aria-invalid={invalid || undefined}
      {...props}
    />
  );
});

/** Change event shape kept from the native <select> so `onChange={(e) => …e.target.value}` callers keep working. */
export type SelectChangeEvent = { target: { value: string; name: string }; currentTarget: { value: string; name: string } };

export type SelectProps = Omit<SearchableSelectProps, "value" | "onChange" | "options"> & {
  value?: string | number | null;
  onChange?: (e: SelectChangeEvent) => void;
  /** Called with the new value directly. */
  onValueChange?: (value: string) => void;
  /** Option list. If omitted, <option> / <optgroup> children are parsed instead. */
  options?: SelectOption[];
  children?: React.ReactNode;
};

function textOf(node: React.ReactNode): string {
  if (node == null || typeof node === "boolean") return "";
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(textOf).join("");
  if (React.isValidElement<{ children?: React.ReactNode }>(node)) return textOf(node.props.children);
  return "";
}

type OptionLikeProps = { value?: string | number; children?: React.ReactNode; disabled?: boolean; label?: string };

/** Turn native-style <option> / <optgroup> children into SearchableSelect options. */
export function optionsFromChildren(children: React.ReactNode, group?: string): SelectOption[] {
  const out: SelectOption[] = [];
  React.Children.forEach(children, (child) => {
    if (!React.isValidElement<OptionLikeProps>(child)) return;
    if (child.type === React.Fragment) {
      out.push(...optionsFromChildren(child.props.children, group));
    } else if (child.type === "optgroup") {
      out.push(
        ...optionsFromChildren(child.props.children, child.props.label).map((o) => ({
          ...o,
          disabled: o.disabled || child.props.disabled,
        }))
      );
    } else if (child.type === "option") {
      const label = child.props.label ?? textOf(child.props.children);
      out.push({ value: String(child.props.value ?? label), label, disabled: child.props.disabled, group });
    }
  });
  return out;
}

/** Themed searchable dropdown with a native-<select>-like API (see SearchableSelect). */
export const Select = React.forwardRef<HTMLButtonElement, SelectProps>(function Select(
  { value, onChange, onValueChange, options, children, name, ...props },
  ref
) {
  const opts = React.useMemo(() => options ?? optionsFromChildren(children), [options, children]);
  return (
    <SearchableSelect
      ref={ref}
      {...props}
      name={name}
      value={value == null ? "" : String(value)}
      options={opts}
      onChange={(v) => {
        onValueChange?.(v);
        const target = { value: v, name: name || "" };
        onChange?.({ target, currentTarget: target });
      }}
    />
  );
});

export function Field({
  label,
  hint,
  error,
  required,
  htmlFor,
  className,
  children,
}: {
  label: React.ReactNode;
  hint?: React.ReactNode;
  error?: string;
  required?: boolean;
  htmlFor?: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div className={cn("space-y-1.5", className)}>
      <label htmlFor={htmlFor} className="block text-[13px] font-medium text-slate-700">
        {label}
        {required && <span className="ml-0.5 text-rose-500">*</span>}
      </label>
      {children}
      {error ? (
        <p className="text-xs font-medium text-rose-600" role="alert">
          {error}
        </p>
      ) : hint ? (
        <p className="text-xs text-slate-500 leading-relaxed">{hint}</p>
      ) : null}
    </div>
  );
}

export function Switch({
  checked,
  onChange,
  label,
  description,
  disabled,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label?: React.ReactNode;
  description?: React.ReactNode;
  disabled?: boolean;
}) {
  const btn = (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cn(
        "relative inline-flex h-[26px] w-[44px] shrink-0 items-center rounded-full transition-colors duration-200",
        checked ? "bg-sky-600 shadow-[0_0_14px_-2px_var(--primary-glow)]" : "bg-slate-200 dark:bg-slate-300"
      )}
    >
      <span
        className={cn(
          "inline-block h-[22px] w-[22px] rounded-full bg-white shadow-sm ring-1 ring-black/5 transition-transform duration-200 ease-[cubic-bezier(0.32,0.72,0,1)] dark:bg-[#E8EEF7]",
          checked ? "translate-x-[20px]" : "translate-x-[2px]"
        )}
      />
    </button>
  );
  if (!label) return btn;
  return (
    <div className="flex items-start justify-between gap-4">
      <div className="min-w-0">
        <div className="text-sm font-medium text-slate-800">{label}</div>
        {description && <div className="mt-0.5 text-xs text-slate-500 leading-relaxed">{description}</div>}
      </div>
      {btn}
    </div>
  );
}

/* ---------------------------- Overlays ---------------------------- */

/**
 * Renders children into document.body. Overlays must escape <main>: page-transition
 * animations give it a transform/filter, which turns `position: fixed` into
 * "relative to main" and pushes dialogs off-screen on long pages.
 */
export function Portal({ children }: { children: React.ReactNode }) {
  const [mounted, setMounted] = useState(false);
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => setMounted(true), []);
  if (!mounted) return null;
  // Shell layouts provide #overlay-root inside their branded wrapper so tenant colour vars still apply.
  return createPortal(children, document.getElementById("overlay-root") || document.body);
}

/** Open overlays, newest last. Escape closes only the top one (a dialog over a drawer). */
const overlayStack: symbol[] = [];

function useEscape(open: boolean, onClose: () => void) {
  // Latest onClose without re-subscribing: re-running the effect would move this overlay to the top of the stack.
  const closeRef = React.useRef(onClose);
  useEffect(() => {
    closeRef.current = onClose;
  });
  useEffect(() => {
    if (!open) return;
    const id = Symbol("overlay");
    overlayStack.push(id);
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || overlayStack[overlayStack.length - 1] !== id) return;
      e.stopImmediatePropagation();
      closeRef.current();
    };
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      const i = overlayStack.indexOf(id);
      if (i !== -1) overlayStack.splice(i, 1);
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [open]);
}

export function Modal({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  size = "md",
}: {
  open: boolean;
  onClose: () => void;
  title: React.ReactNode;
  description?: React.ReactNode;
  children: React.ReactNode;
  footer?: React.ReactNode;
  size?: "sm" | "md" | "lg" | "xl";
}) {
  useEscape(open, onClose);
  if (!open) return null;
  const width = { sm: "max-w-md", md: "max-w-lg", lg: "max-w-2xl", xl: "max-w-4xl" }[size];
  return (
    <Portal>
    <div className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center sm:p-6" role="dialog" aria-modal="true">
      <div className="absolute inset-0 bg-slate-950/40 backdrop-blur-md animate-backdrop-in dark:bg-black/60" onClick={onClose} />
      <div
        className={cn(
          "relative w-full bg-white/95 backdrop-blur-2xl shadow-2xl ring-1 ring-black/5 animate-window-in flex flex-col max-h-[92vh] rounded-t-[22px] sm:rounded-[20px] dark:bg-[var(--card-elevated)] dark:ring-[#fff]/10 dark:shadow-[inset_0_1px_0_0_rgb(255_255_255/0.06),0_30px_80px_-20px_rgb(0_0_0/0.85)]",
          width
        )}
      >
        <div className="flex items-start justify-between gap-4 px-6 pt-5 pb-4 border-b border-slate-100">
          <div className="min-w-0">
            <h2 className="text-[17px] font-semibold tracking-tight text-slate-900">{title}</h2>
            {description && <p className="mt-1 text-[13px] text-slate-500 leading-relaxed">{description}</p>}
          </div>
          <button
            onClick={onClose}
            aria-label="Close"
            className="-mr-2 -mt-1 h-9 w-9 shrink-0 inline-flex items-center justify-center rounded-full text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X size={18} />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-6 py-5">{children}</div>
        {footer && (
          <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 px-6 py-4 border-t border-slate-100 bg-slate-50/60 rounded-b-[18px]">
            {footer}
          </div>
        )}
      </div>
    </div>
    </Portal>
  );
}

export function Drawer({
  open,
  onClose,
  title,
  subtitle,
  children,
  footer,
  width = "max-w-xl",
}: {
  open: boolean;
  onClose: () => void;
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  children: React.ReactNode;
  footer?: React.ReactNode;
  width?: string;
}) {
  useEscape(open, onClose);
  if (!open) return null;
  return (
    <Portal>
    <div className="fixed inset-0 z-[60] flex justify-end" role="dialog" aria-modal="true">
      <div className="absolute inset-0 bg-slate-950/30 backdrop-blur-md animate-backdrop-in dark:bg-black/55" onClick={onClose} />
      <aside
        className={cn(
          "relative h-full w-full bg-white shadow-2xl flex flex-col animate-sheet-in dark:bg-[var(--card-elevated)] dark:border-l dark:border-[#fff]/[0.08]",
          width
        )}
      >
        <div className="flex items-start justify-between gap-4 px-6 py-4 border-b border-slate-100">
          <div className="min-w-0">
            <h2 className="text-[17px] font-semibold tracking-tight text-slate-900 truncate">{title}</h2>
            {subtitle && <div className="mt-0.5 text-[13px] text-slate-500">{subtitle}</div>}
          </div>
          <button
            onClick={onClose}
            aria-label="Close"
            className="-mr-2 h-9 w-9 shrink-0 inline-flex items-center justify-center rounded-full text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X size={18} />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-6 py-5">{children}</div>
        {footer && <div className="px-6 py-4 border-t border-slate-100 bg-slate-50/60 flex flex-wrap gap-2">{footer}</div>}
      </aside>
    </div>
    </Portal>
  );
}

/** Promise-free confirm dialog. */
export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = "Confirm",
  tone = "primary",
  loading,
  onConfirm,
  onClose,
}: {
  open: boolean;
  title: string;
  message: React.ReactNode;
  confirmLabel?: string;
  tone?: "primary" | "danger";
  loading?: boolean;
  onConfirm: () => void;
  onClose: () => void;
}) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      size="sm"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={loading}>
            Cancel
          </Button>
          <Button variant={tone === "danger" ? "danger" : "primary"} onClick={onConfirm} loading={loading}>
            {confirmLabel}
          </Button>
        </>
      }
    >
      <div className="text-sm text-slate-600 leading-relaxed">{message}</div>
    </Modal>
  );
}

type ConfirmOptions = { title: string; message: React.ReactNode; confirmLabel?: string; tone?: "primary" | "danger" };

/**
 * Promise-based replacement for window.confirm():
 *   const [confirm, confirmDialog] = useConfirm();
 *   if (!(await confirm({ title: "Delete?", message: "…", tone: "danger" }))) return;
 *   …render {confirmDialog} once in the page.
 */
export function useConfirm(): [(opts: ConfirmOptions) => Promise<boolean>, React.ReactNode] {
  const [state, setState] = useState<(ConfirmOptions & { resolve: (ok: boolean) => void }) | null>(null);
  const confirm = useCallback(
    (opts: ConfirmOptions) => new Promise<boolean>((resolve) => setState({ ...opts, resolve })),
    []
  );
  const settle = (ok: boolean) => {
    state?.resolve(ok);
    setState(null);
  };
  const dialog = (
    <ConfirmDialog
      open={!!state}
      title={state?.title || ""}
      message={<span className="whitespace-pre-line">{state?.message}</span>}
      confirmLabel={state?.confirmLabel}
      tone={state?.tone}
      onConfirm={() => settle(true)}
      onClose={() => settle(false)}
    />
  );
  return [confirm, dialog];
}

/* ------------------------------ Misc ------------------------------ */

export function Spinner({ className, size = 18 }: { className?: string; size?: number }) {
  return <Loader2 size={size} className={cn("animate-spin text-slate-400", className)} />;
}

export function CopyButton({ value, label = "Copy", className }: { value: string; label?: string; className?: string }) {
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);
  return (
    <Button
      variant="secondary"
      size="sm"
      className={className}
      icon={copied ? <Check size={14} className="text-emerald-600" /> : <Copy size={14} />}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(value);
        } catch {
          const ta = document.createElement("textarea");
          ta.value = value;
          document.body.appendChild(ta);
          ta.select();
          document.execCommand("copy");
          ta.remove();
        }
        setCopied(true);
        if (timer.current) clearTimeout(timer.current);
        timer.current = setTimeout(() => setCopied(false), 1600);
      }}
    >
      {copied ? "Copied" : label}
    </Button>
  );
}

export function StatCard({
  label,
  value,
  icon,
  hint,
}: {
  label: string;
  value: React.ReactNode;
  icon?: React.ReactNode;
  hint?: React.ReactNode;
  /** Kept for callers; the UI uses one accent (brand blue) for every stat. */
  tone?: Tone;
}) {
  return (
    <Card className="group relative overflow-hidden p-4 sm:p-5 transition-all duration-300 hover:-translate-y-0.5 hover:border-slate-300/80">
      <div
        aria-hidden
        className={cn(
          "pointer-events-none absolute -right-10 -top-10 h-32 w-32 rounded-full opacity-20 blur-2xl transition-opacity duration-500 group-hover:opacity-50 dark:opacity-25",
          dotClasses.sky
        )}
      />
      <div className="relative flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="text-[12px] font-medium text-slate-500">{label}</div>
          <div className="mt-1.5 text-[26px] font-semibold tracking-tight text-slate-900 tabular-nums">{value}</div>
        </div>
        {icon && (
          <div
            className={cn(
              "h-10 w-10 shrink-0 rounded-[12px] inline-flex items-center justify-center ring-1 ring-inset transition-transform duration-300 group-hover:scale-110 group-hover:-rotate-3",
              toneClasses.sky
            )}
          >
            {icon}
          </div>
        )}
      </div>
      {hint && <div className="relative mt-2 text-xs text-slate-500">{hint}</div>}
    </Card>
  );
}

/** Tenant logo with a coloured-initials fallback. Uses <img> so any logo host works. */
export function TenantLogo({
  name,
  logoUrl,
  color = "#0A5CE6",
  size = 40,
  className,
}: {
  name: string;
  logoUrl?: string;
  color?: string;
  size?: number;
  className?: string;
}) {
  const [failed, setFailed] = useState(false);
  if (logoUrl && !failed) {
    return (
      <span
        className={cn("light-island inline-flex shrink-0 items-center justify-center overflow-hidden rounded-[10px] bg-white ring-1 ring-slate-200/80", className)}
        style={{ width: size, height: size }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={logoUrl} alt={`${name} logo`} className="h-full w-full object-contain p-1" onError={() => setFailed(true)} />
      </span>
    );
  }
  return (
    <span
      className={cn("inline-flex shrink-0 items-center justify-center rounded-[10px] font-semibold text-white", className)}
      style={{ width: size, height: size, background: color, fontSize: Math.round(size * 0.38) }}
      aria-hidden
    >
      {initialsOf(name)}
    </span>
  );
}

export function Segmented<T extends string>({
  value,
  onChange,
  options,
  className,
}: {
  value: T;
  onChange: (v: T) => void;
  options: { value: T; label: React.ReactNode; count?: number }[];
  className?: string;
}) {
  return (
    <div className={cn("inline-flex max-w-full overflow-x-auto no-scrollbar rounded-[11px] bg-slate-100 p-1 gap-0.5", className)} role="tablist">
      {options.map((o) => {
        const active = o.value === value;
        return (
          <button
            key={o.value}
            role="tab"
            aria-selected={active}
            onClick={() => onChange(o.value)}
            className={cn(
              "inline-flex items-center gap-1.5 whitespace-nowrap rounded-[8px] px-3 h-8 text-[13px] font-medium transition-all",
              active ? "bg-white text-slate-900 shadow-sm ring-1 ring-black/5 dark:bg-slate-200/70 dark:ring-slate-300/60" : "text-slate-500 hover:text-slate-800"
            )}
          >
            {o.label}
            {o.count !== undefined && (
              <span className={cn("text-[11px] tabular-nums", active ? "text-sky-700" : "text-slate-400")}>{o.count}</span>
            )}
          </button>
        );
      })}
    </div>
  );
}

/** Read a picked image file as a data URL, rejecting non-images and files over `maxMb`. */
export function readImageFile(file: File, maxMb = 2): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!/^image\/(png|jpe?g|webp|svg\+xml)$/.test(file.type)) return reject(new Error("Use a PNG, JPG, WEBP or SVG image"));
    if (file.size > maxMb * 1024 * 1024) return reject(new Error(`Image must be under ${maxMb} MB`));
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("Couldn't read that file"));
    reader.readAsDataURL(file);
  });
}

export function formatDate(value?: string | Date | null, withTime = false): string {
  if (!value) return "—";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    ...(withTime ? { hour: "2-digit", minute: "2-digit" } : {}),
  });
}
