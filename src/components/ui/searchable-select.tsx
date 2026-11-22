"use client";

/**
 * Themed, searchable dropdown (replaces native <select>).
 * Value in / out is a plain string, like the native control. The popover is
 * portalled and fixed-positioned so it escapes overflow-hidden cards, drawers
 * and modals, and follows the app's light/dark palette.
 */
import * as React from "react";
import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Check, ChevronDown, Search } from "lucide-react";
import { cn } from "@/lib/utils";
import { Portal } from "@/components/ui/kit";

export interface SelectOption {
  value: string;
  label: string;
  hint?: string;
  disabled?: boolean;
  group?: string;
}

export interface SearchableSelectProps {
  value: string;
  onChange: (value: string) => void;
  options: SelectOption[];
  placeholder?: string;
  searchPlaceholder?: string;
  id?: string;
  name?: string;
  required?: boolean;
  disabled?: boolean;
  invalid?: boolean;
  /** "sm" for compact filter bars. */
  size?: "sm" | "md";
  /** Applied to the trigger button (height / width overrides). */
  className?: string;
  title?: string;
  "aria-label"?: string;
  "aria-describedby"?: string;
  /** Show the search box (default on — every dropdown in the app is searchable). */
  searchable?: boolean;
}

const norm = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "");

function filterOptions(options: SelectOption[], query: string) {
  const q = norm(query.trim());
  if (!q) return options;
  return options.filter((o) => norm(`${o.label} ${o.hint || ""} ${o.group || ""}`).includes(q));
}

export const SearchableSelect = React.forwardRef<HTMLButtonElement, SearchableSelectProps>(function SearchableSelect(
  {
    value,
    onChange,
    options,
    placeholder = "Select…",
    searchPlaceholder = "Search…",
    id,
    name,
    required,
    disabled,
    invalid,
    size = "md",
    className,
    title,
    searchable,
    ...aria
  },
  ref
) {
  const triggerRef = useRef<HTMLButtonElement>(null);
  const popRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const uid = useId();
  const listId = `${uid}-list`;
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(-1);
  const [pos, setPos] = useState<{ top?: number; bottom?: number; left: number; minWidth: number; listMax: number; above: boolean } | null>(
    null
  );

  React.useImperativeHandle(ref, () => triggerRef.current as HTMLButtonElement);

  const showSearch = searchable ?? true;
  const selected = options.find((o) => o.value === value);
  const sm = size === "sm";

  const filtered = useMemo(() => (showSearch ? filterOptions(options, query) : options), [options, query, showSearch]);

  const enabledIdx = useCallback((list: SelectOption[]) => list.flatMap((o, i) => (o.disabled ? [] : [i])), []);

  const openMenu = (initialQuery = "") => {
    if (disabled) return;
    const base = showSearch ? filterOptions(options, initialQuery) : options;
    let start = -1;
    if (!initialQuery) start = base.findIndex((o) => o.value === value && !o.disabled);
    else if (!showSearch) {
      // Typeahead on a short list: jump to the first label starting with the typed text.
      const q = norm(initialQuery);
      start = base.findIndex((o) => !o.disabled && norm(o.label).startsWith(q));
    }
    if (start < 0) start = enabledIdx(base)[0] ?? -1;
    setQuery(showSearch ? initialQuery : "");
    setActive(start);
    setOpen(true);
  };

  const close = useCallback((refocus = true) => {
    setOpen(false);
    setQuery("");
    if (refocus) triggerRef.current?.focus();
  }, []);

  const pick = (o: SelectOption | undefined) => {
    if (!o || o.disabled) return;
    if (o.value !== value) onChange(o.value);
    close();
  };

  // Position under (or above) the trigger; re-measure on scroll / resize.
  const place = useCallback(() => {
    const r = triggerRef.current?.getBoundingClientRect();
    if (!r) return;
    const gap = 6;
    const searchH = showSearch ? 48 : 0;
    const rowH = sm ? 32 : 36;
    const wanted = Math.min(288, Math.max(1, options.length) * rowH) + searchH + 12;
    const below = window.innerHeight - r.bottom - gap - 8;
    const aboveSpace = r.top - gap - 8;
    const above = below < wanted && aboveSpace > below;
    const avail = above ? aboveSpace : below;
    const listMax = Math.max(rowH * 2, Math.min(288, avail - searchH - 12));
    const minWidth = Math.max(r.width, 200);
    const left = Math.max(8, Math.min(r.left, window.innerWidth - minWidth - 8));
    setPos(
      above
        ? { bottom: window.innerHeight - r.top + gap, left, minWidth, listMax, above }
        : { top: r.bottom + gap, left, minWidth, listMax, above }
    );
  }, [options.length, showSearch, sm]);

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

  // Focus the search box (or the list) once the popover is on screen.
  useEffect(() => {
    if (!open || !pos) return;
    const el = showSearch ? searchRef.current : listRef.current;
    if (el && document.activeElement !== el) {
      el.focus({ preventScroll: true });
      if (showSearch && searchRef.current) {
        const n = searchRef.current.value.length;
        searchRef.current.setSelectionRange(n, n);
      }
    }
  }, [open, pos, showSearch]);

  // Keep the active row in view.
  useEffect(() => {
    if (!open || active < 0) return;
    listRef.current?.querySelector<HTMLElement>(`[data-idx="${active}"]`)?.scrollIntoView({ block: "nearest" });
  }, [open, active, pos]);

  const move = (dir: number | "first" | "last") => {
    const idx = enabledIdx(filtered);
    if (!idx.length) return setActive(-1);
    if (dir === "first") return setActive(idx[0]);
    if (dir === "last") return setActive(idx[idx.length - 1]);
    const at = idx.indexOf(active);
    if (at < 0) return setActive(dir > 0 ? idx[0] : idx[idx.length - 1]);
    setActive(idx[Math.min(idx.length - 1, Math.max(0, at + dir))]);
  };

  const onPopKeyDown = (e: React.KeyboardEvent) => {
    switch (e.key) {
      case "ArrowDown":
        e.preventDefault();
        move(1);
        break;
      case "ArrowUp":
        e.preventDefault();
        move(-1);
        break;
      case "Home":
        e.preventDefault();
        move("first");
        break;
      case "End":
        e.preventDefault();
        move("last");
        break;
      case "PageDown":
        e.preventDefault();
        move(6);
        break;
      case "PageUp":
        e.preventDefault();
        move(-6);
        break;
      case "Enter":
        e.preventDefault();
        pick(filtered[active]);
        break;
      case "Escape":
        e.preventDefault();
        e.stopPropagation();
        // Kit modals listen on document; stop them seeing this Escape too.
        e.nativeEvent.stopImmediatePropagation();
        close();
        break;
      case "Tab":
        close(false);
        break;
      default:
        // Typeahead when there is no search box.
        if (!showSearch && e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
          const q = norm(e.key);
          const from = active + 1;
          const order = [...filtered.slice(from).map((o, i) => [o, i + from] as const), ...filtered.slice(0, from).map((o, i) => [o, i] as const)];
          const hit = order.find(([o]) => !o.disabled && norm(o.label).startsWith(q));
          if (hit) setActive(hit[1]);
        }
    }
  };

  const onTriggerKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (open || disabled) return;
    if (e.key === "ArrowDown" || e.key === "ArrowUp" || e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      openMenu();
    } else if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
      e.preventDefault();
      openMenu(e.key);
    }
  };

  const activeId = active >= 0 && filtered[active] ? `${uid}-opt-${active}` : undefined;
  const isPlaceholder = !selected || selected.value === "";

  return (
    <>
      <button
        ref={triggerRef}
        id={id}
        type="button"
        title={title}
        disabled={disabled}
        onClick={() => (open ? close() : openMenu())}
        onKeyDown={onTriggerKeyDown}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-label={aria["aria-label"]}
        aria-describedby={aria["aria-describedby"]}
        className={cn(
          "group relative w-full inline-flex items-center gap-2 rounded-[10px] border bg-white text-left shadow-xs transition-[border-color,box-shadow,background-color] focus:outline-none focus-visible:border-sky-500 focus-visible:ring-4 focus-visible:ring-sky-500/15 disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-500 dark:bg-slate-50",
          sm ? "h-8 pl-2.5 pr-2 text-xs" : "h-10 pl-3 pr-2.5 text-sm",
          open
            ? "border-sky-500 ring-4 ring-sky-500/15"
            : invalid
              ? "border-rose-400 focus-visible:border-rose-500 focus-visible:ring-rose-500/12"
              : "border-slate-200 hover:border-slate-300",
          className
        )}
      >
        <span className={cn("min-w-0 flex-1 truncate", isPlaceholder ? "text-slate-400" : "text-slate-900")}>
          {selected ? selected.label : placeholder}
        </span>
        <ChevronDown
          size={sm ? 14 : 16}
          aria-hidden
          className={cn(
            "shrink-0 transition-[transform,color] duration-200",
            open ? "rotate-180 text-sky-600" : "text-slate-400 group-hover:text-sky-600"
          )}
        />
      </button>
      {(name || required) && (
        // Carries the value for form posts and native `required` validation.
        <input
          tabIndex={-1}
          aria-hidden
          name={name}
          value={value}
          required={required}
          disabled={disabled}
          onChange={() => {}}
          onFocus={() => triggerRef.current?.focus()}
          className="sr-only"
        />
      )}

      {open && pos && (
        <Portal>
          <div
            ref={popRef}
            onKeyDown={onPopKeyDown}
            onClick={(e) => e.stopPropagation()}
            style={{ top: pos.top, bottom: pos.bottom, left: pos.left, minWidth: pos.minWidth, maxWidth: "min(420px, calc(100vw - 16px))" }}
            className={cn(
              "fixed z-[95] overflow-hidden rounded-[14px] bg-white/95 ring-1 ring-black/5 backdrop-blur-2xl animate-pop",
              "shadow-[0_24px_60px_-20px_rgb(15_23_42/0.35),0_2px_6px_-2px_rgb(15_23_42/0.12)]",
              "dark:bg-[var(--card-elevated)] dark:ring-[#fff]/10 dark:shadow-[inset_0_1px_0_0_rgb(255_255_255/0.06),0_30px_70px_-20px_rgb(0_0_0/0.9)]",
              pos.above ? "origin-bottom" : "origin-top"
            )}
          >
            {showSearch && (
              <div className="relative border-b border-slate-200/70 p-1.5">
                <Search size={14} aria-hidden className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  ref={searchRef}
                  type="text"
                  value={query}
                  onChange={(e) => {
                    const q = e.target.value;
                    setQuery(q);
                    setActive(enabledIdx(filterOptions(options, q))[0] ?? -1);
                  }}
                  placeholder={searchPlaceholder}
                  role="combobox"
                  aria-expanded
                  aria-controls={listId}
                  aria-activedescendant={activeId}
                  aria-autocomplete="list"
                  aria-label={searchPlaceholder}
                  autoComplete="off"
                  spellCheck={false}
                  className="h-9 w-full rounded-[9px] bg-slate-100/70 pl-8 pr-2.5 text-[13px] text-slate-900 placeholder:text-slate-400 transition-[box-shadow,background-color] focus:bg-white focus:outline-none focus:ring-2 focus:ring-sky-500/30 dark:bg-slate-100"
                />
              </div>
            )}
            <div
              ref={listRef}
              id={listId}
              role="listbox"
              tabIndex={showSearch ? -1 : 0}
              aria-label={aria["aria-label"]}
              aria-labelledby={!aria["aria-label"] && id ? id : undefined}
              aria-activedescendant={showSearch ? undefined : activeId}
              style={{ maxHeight: pos.listMax }}
              className="overflow-y-auto overscroll-contain p-1.5 focus:outline-none"
            >
              {filtered.length === 0 && <div className="px-3 py-6 text-center text-[13px] text-slate-400">No matches</div>}
              {filtered.map((o, i) => {
                const header = o.group && o.group !== filtered[i - 1]?.group;
                const isSel = o.value === value;
                const isActive = i === active;
                return (
                  <React.Fragment key={`${o.group || ""}::${o.value}::${i}`}>
                    {header && (
                      <div
                        role="presentation"
                        className={cn(
                          "px-2.5 pb-1 pt-2 text-[10.5px] font-semibold uppercase tracking-wider text-slate-400",
                          i > 0 && "mt-1 border-t border-slate-200/70"
                        )}
                      >
                        {o.group}
                      </div>
                    )}
                    <div
                      id={`${uid}-opt-${i}`}
                      data-idx={i}
                      role="option"
                      aria-selected={isSel}
                      aria-disabled={o.disabled || undefined}
                      onPointerMove={() => !o.disabled && active !== i && setActive(i)}
                      onPointerDown={(e) => e.preventDefault()}
                      onClick={() => pick(o)}
                      className={cn(
                        "relative flex cursor-pointer select-none items-center gap-2 rounded-[9px] pl-2.5 pr-8 transition-colors duration-100",
                        sm ? "min-h-8 py-1.5 text-xs" : "min-h-9 py-2 text-[13.5px]",
                        isActive && !o.disabled && "bg-sky-50 text-sky-900 dark:bg-sky-500/15",
                        !isActive && (isSel ? "text-sky-700" : "text-slate-800"),
                        isSel && "font-semibold",
                        o.disabled && "cursor-not-allowed opacity-40"
                      )}
                    >
                      <span className="min-w-0 flex-1">
                        <span className="block truncate">{o.label}</span>
                        {o.hint && <span className="block truncate text-[11.5px] font-normal text-slate-500">{o.hint}</span>}
                      </span>
                      {isSel && (
                        <Check size={sm ? 13 : 15} aria-hidden className="absolute right-2.5 top-1/2 -translate-y-1/2 text-sky-600" />
                      )}
                    </div>
                  </React.Fragment>
                );
              })}
            </div>
          </div>
        </Portal>
      )}
    </>
  );
});
