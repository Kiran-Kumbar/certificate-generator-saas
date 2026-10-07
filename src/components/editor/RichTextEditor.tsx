"use client";

import { useEffect, useImperativeHandle, useLayoutEffect, useRef, useState } from "react";
import { Bold, Braces, Code2, Italic, Palette, RemoveFormatting, Underline } from "lucide-react";
import {
  BRAND_BLUE,
  BRAND_GOLD,
  normalizeHexColor,
  parseRichText,
  RichRun,
  RunStyle,
  serializeRichRuns,
} from "@/lib/rich-text";

export interface EditorVariable {
  key: string;
  label: string;
}

export type FormatCommand = "bold" | "italic" | "underline" | "foreColor" | "removeFormat";

export interface RichTextEditorHandle {
  /**
   * Apply formatting to the words / variables selected in the editor (a bare caret
   * selects the word or variable under it). Returns false when the editor has no
   * selection, so the caller can style the whole element instead.
   */
  applyToSelection: (command: FormatCommand, arg?: string, opts?: { useSaved?: boolean }) => boolean;
  /** True while the caret / selection is inside the editor */
  hasFocus: () => boolean;
}

interface RichTextEditorProps {
  ref?: React.Ref<RichTextEditorHandle>;
  /** Markup: <b>, <normal>, <i>, <u>, <color=#hex>, <blue>, <gold>, \n and {{variables}} */
  value: string;
  /** Element-level style; markup only stores differences from it */
  base: RunStyle;
  onChange: (markup: string) => void;
  variables: EditorVariable[];
  serif?: boolean;
  id?: string;
  placeholder?: string;
}

const ZWSP = "​";
const VARIABLE_SPLIT = /(\{\{\s*\w+\s*\}\})/g;
const VARIABLE_EXACT = /^\{\{\s*(\w+)\s*\}\}$/;
const VARIABLE_GLOBAL = /\{\{\s*\w+\s*\}\}/g;
// Chip inherits weight / style / colour so formatting applied to a variable stays visible
const CHIP_CLASS = "rounded bg-sky-100/80 px-0.5 ring-1 ring-sky-300 cursor-pointer";

const SWATCHES = [
  { label: "Black", value: "#000000" },
  { label: "Brand Blue", value: BRAND_BLUE },
  { label: "Brand Gold", value: BRAND_GOLD },
  { label: "Slate", value: "#334155" },
  { label: "Red", value: "#b91c1c" },
  { label: "Green", value: "#15803d" },
];

function escapeHtml(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function chipHtml(key: string): string {
  return `<span contenteditable="false" data-var="${escapeHtml(key)}" class="${CHIP_CLASS}">{{${escapeHtml(key)}}}</span>`;
}

function cleanText(raw: string): string {
  return raw.split(ZWSP).join("").replace(/ /g, " ");
}

/** Markup → editable HTML. Only differences from the base style become inline styles. */
function markupToHtml(markup: string, base: RunStyle): string {
  const baseColor = normalizeHexColor(base.color);
  return parseRichText(markup, base)
    .map((run) => {
      if (run.text === "\n") return "<br>";
      const css: string[] = [];
      if (run.bold && !base.bold) css.push("font-weight:700");
      if (!run.bold && base.bold) css.push("font-weight:400");
      if (run.italic && !base.italic) css.push("font-style:italic");
      if (run.underline && !base.underline) css.push("text-decoration:underline");
      const color = normalizeHexColor(run.color);
      if (color && color !== baseColor) css.push(`color:${color}`);
      const inner = run.text
        .split(VARIABLE_SPLIT)
        .map((part) => {
          const m = VARIABLE_EXACT.exec(part);
          return m ? chipHtml(m[1]) : escapeHtml(part);
        })
        .join("");
      return css.length ? `<span style="${css.join(";")}">${inner}</span>` : inner;
    })
    .join("");
}

function styleOf(el: Element, root: HTMLElement): RunStyle {
  const cs = window.getComputedStyle(el);
  let underline = false;
  // text-decoration is not inherited in computed style: walk up to the root
  for (let cur: Element | null = el; cur; cur = cur.parentElement) {
    if (window.getComputedStyle(cur).textDecorationLine.includes("underline")) {
      underline = true;
      break;
    }
    if (cur === root) break;
  }
  return {
    bold: (Number(cs.fontWeight) || (cs.fontWeight === "bold" ? 700 : 400)) >= 600,
    italic: cs.fontStyle === "italic" || cs.fontStyle.startsWith("oblique"),
    underline,
    color: normalizeHexColor(cs.color),
  };
}

// ---------------------------------------------------------------------------
// DOM ⇄ character model. Every visible character (variables count as their
// "{{key}}" text, line breaks as "\n") gets an offset and a style, so formatting
// is applied exactly to the selected characters — never to the whole element.
// ---------------------------------------------------------------------------

interface Segment {
  node: Node;
  start: number;
  text: string;
  style: RunStyle;
}

function collectSegments(root: HTMLElement, base: RunStyle): Segment[] {
  const segs: Segment[] = [];
  let pos = 0;
  const push = (node: Node, text: string, style: RunStyle) => {
    segs.push({ node, start: pos, text, style });
    pos += text.length;
  };
  const walk = (node: Node) => {
    node.childNodes.forEach((child) => {
      if (child.nodeType === Node.TEXT_NODE) {
        const text = cleanText(child.textContent || "");
        if (text && child.parentElement) push(child, text, styleOf(child.parentElement, root));
        return;
      }
      if (!(child instanceof HTMLElement)) return;
      if (child.tagName === "BR") {
        push(child, "\n", base);
        return;
      }
      if (child.dataset.var) {
        push(child, `{{${child.dataset.var}}}`, styleOf(child.parentElement || root, root));
        return;
      }
      const isBlock = child.tagName === "DIV" || child.tagName === "P";
      const last = segs[segs.length - 1];
      if (isBlock && last && !last.text.endsWith("\n")) push(child, "\n", base);
      walk(child);
    });
  };
  walk(root);
  return segs;
}

function totalLength(segs: Segment[]): number {
  const last = segs[segs.length - 1];
  return last ? last.start + last.text.length : 0;
}

/** Offset of the first character at or after `node` in document order. */
function offsetBefore(segs: Segment[], node: Node): number {
  for (const s of segs) {
    if (
      s.node === node ||
      node.contains(s.node) ||
      node.compareDocumentPosition(s.node) & Node.DOCUMENT_POSITION_FOLLOWING
    ) {
      return s.start;
    }
  }
  return totalLength(segs);
}

/** Offset just after the last character inside `node`. */
function offsetAfter(segs: Segment[], node: Node): number {
  let found: Segment | null = null;
  for (const s of segs) if (s.node === node || node.contains(s.node)) found = s;
  return found ? found.start + found.text.length : offsetBefore(segs, node);
}

function domPointToOffset(segs: Segment[], node: Node, offset: number): number {
  if (node.nodeType === Node.TEXT_NODE) {
    const seg = segs.find((s) => s.node === node);
    if (seg) return seg.start + cleanText((node.textContent || "").slice(0, offset)).length;
    return offsetBefore(segs, node);
  }
  if (node instanceof HTMLElement && node.dataset.var) {
    return offset === 0 ? offsetBefore(segs, node) : offsetAfter(segs, node);
  }
  const child = node.childNodes[offset];
  return child ? offsetBefore(segs, child) : offsetAfter(segs, node);
}

function offsetToDomPoint(root: HTMLElement, target: number): { node: Node; offset: number } {
  let remaining = target;
  let result: { node: Node; offset: number } | null = null;
  const indexOf = (n: Node) => Array.prototype.indexOf.call(n.parentNode?.childNodes || [], n) as number;
  const walk = (node: Node): boolean => {
    for (const child of Array.from(node.childNodes)) {
      if (child.nodeType === Node.TEXT_NODE) {
        const len = (child.textContent || "").length;
        if (remaining <= len) {
          result = { node: child, offset: remaining };
          return true;
        }
        remaining -= len;
      } else if (child instanceof HTMLElement) {
        const len = child.tagName === "BR" ? 1 : child.dataset.var ? `{{${child.dataset.var}}}`.length : -1;
        if (len >= 0) {
          if (remaining === 0) {
            result = { node: child.parentNode!, offset: indexOf(child) };
            return true;
          }
          if (remaining <= len) {
            remaining = 0;
            result = { node: child.parentNode!, offset: indexOf(child) + 1 };
            return true;
          }
          remaining -= len;
        } else if (walk(child)) {
          return true;
        }
      }
    }
    return false;
  };
  walk(root);
  return result || { node: root, offset: root.childNodes.length };
}

interface StyledChar {
  ch: string;
  style: RunStyle;
}

function charsToRuns(chars: StyledChar[]): RichRun[] {
  const runs: RichRun[] = [];
  for (const { ch, style } of chars) {
    const last = runs[runs.length - 1];
    if (
      last &&
      ch !== "\n" &&
      last.text !== "\n" &&
      last.bold === style.bold &&
      last.italic === style.italic &&
      last.underline === style.underline &&
      normalizeHexColor(last.color) === normalizeHexColor(style.color)
    ) {
      last.text += ch;
    } else {
      runs.push({ text: ch, ...style });
    }
  }
  while (runs.length && runs[runs.length - 1].text === "\n") runs.pop();
  return runs;
}

function segmentsToChars(segs: Segment[]): StyledChar[] {
  const chars: StyledChar[] = [];
  for (const s of segs) for (const ch of s.text) chars.push({ ch, style: { ...s.style } });
  return chars;
}

/** Editable DOM → markup, using computed styles so any browser formatting is captured. */
function domToMarkup(root: HTMLElement, base: RunStyle): string {
  const runs = charsToRuns(segmentsToChars(collectSegments(root, base)));
  return serializeRichRuns(runs, { ...base, color: normalizeHexColor(base.color) });
}

/** Grow [start, end) so it never cuts a {{variable}} in half; a bare caret selects its word / variable. */
function expandSelection(text: string, start: number, end: number): [number, number] {
  let s = start;
  let e = end;
  for (const m of text.matchAll(VARIABLE_GLOBAL)) {
    const ts = m.index ?? 0;
    const te = ts + m[0].length;
    if (s === e && s >= ts && s <= te) return [ts, te];
    if (s > ts && s < te) s = ts;
    if (e > ts && e < te) e = te;
  }
  // Only spaces selected (e.g. double-click next to a variable): use the word / variable touching it
  if (s !== e && text.slice(s, e).trim() === "") {
    if (s > 0 && /\S/.test(text[s - 1])) return expandSelection(text, s, s);
    if (e < text.length && /\S/.test(text[e])) return expandSelection(text, e, e);
    return [s, s];
  }
  if (s === e) {
    while (s > 0 && /\S/.test(text[s - 1])) s--;
    while (e < text.length && /\S/.test(text[e])) e++;
  }
  return [s, e];
}

/**
 * WYSIWYG editor for certificate text: select any word or {{variable}} and make it
 * bold / italic / underlined / coloured. Output is the same markup the PDF engine renders.
 */
export function RichTextEditor({
  ref,
  value,
  base,
  onChange,
  variables,
  serif = false,
  id,
  placeholder = "Type certificate text…",
}: RichTextEditorProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const lastEmitted = useRef<string | null>(null);
  const savedRange = useRef<Range | null>(null);
  const [showVars, setShowVars] = useState(false);
  const [showColors, setShowColors] = useState(false);
  const [rawMode, setRawMode] = useState(false);
  const [customKey, setCustomKey] = useState("");

  // Rebuild the DOM only when the value changes from outside (undo, element switch, raw edit)
  useLayoutEffect(() => {
    const root = rootRef.current;
    if (!root || rawMode) return;
    if (value !== lastEmitted.current) {
      root.innerHTML = markupToHtml(value, base);
      lastEmitted.current = value;
    }
  }, [value, base, rawMode]);

  // Remember the last selection inside the editor (also when a drag ends outside it)
  useEffect(() => {
    const onSelectionChange = () => {
      const root = rootRef.current;
      const sel = window.getSelection();
      if (!root || !sel || !sel.rangeCount) return;
      const range = sel.getRangeAt(0);
      if (root.contains(range.commonAncestorContainer)) savedRange.current = range.cloneRange();
    };
    document.addEventListener("selectionchange", onSelectionChange);
    return () => document.removeEventListener("selectionchange", onSelectionChange);
  }, []);

  const emit = () => {
    const root = rootRef.current;
    if (!root) return;
    const markup = domToMarkup(root, base);
    if (markup !== lastEmitted.current) {
      lastEmitted.current = markup;
      onChange(markup);
    }
  };

  const liveRange = (): Range | null => {
    const root = rootRef.current;
    const sel = window.getSelection();
    if (!root || !sel || !sel.rangeCount) return null;
    const range = sel.getRangeAt(0);
    return root.contains(range.commonAncestorContainer) ? range : null;
  };

  const hasFocus = () => !!rootRef.current && document.activeElement === rootRef.current;

  const selectOffsets = (start: number, end: number) => {
    const root = rootRef.current;
    const sel = window.getSelection();
    if (!root || !sel) return;
    const a = offsetToDomPoint(root, start);
    const b = offsetToDomPoint(root, end);
    const range = document.createRange();
    range.setStart(a.node, a.offset);
    range.setEnd(b.node, b.offset);
    root.focus();
    sel.removeAllRanges();
    sel.addRange(range);
    savedRange.current = range.cloneRange();
  };

  const applyToSelection = (command: FormatCommand, arg?: string, opts?: { useSaved?: boolean }): boolean => {
    const root = rootRef.current;
    if (!root || rawMode) return false;
    let range = hasFocus() ? liveRange() : null;
    if (!range && opts?.useSaved && savedRange.current && root.contains(savedRange.current.commonAncestorContainer)) {
      range = savedRange.current;
    }
    if (!range) return false;

    const segs = collectSegments(root, base);
    const chars = segmentsToChars(segs);
    const text = chars.map((c) => c.ch).join("");
    let start = domPointToOffset(segs, range.startContainer, range.startOffset);
    let end = domPointToOffset(segs, range.endContainer, range.endOffset);
    if (start > end) [start, end] = [end, start];
    [start, end] = expandSelection(text, start, end);
    // Caret on empty space: nothing to format, but never fall back to styling the whole element
    if (start >= end) return true;

    const target = chars.slice(start, end).filter((c) => c.ch !== "\n" && /\S/.test(c.ch));
    const pick = target.length ? target : chars.slice(start, end);
    if (command === "bold") {
      const on = !pick.every((c) => c.style.bold);
      for (let i = start; i < end; i++) chars[i].style.bold = on;
    } else if (command === "italic") {
      const on = !pick.every((c) => c.style.italic);
      for (let i = start; i < end; i++) chars[i].style.italic = on;
    } else if (command === "underline") {
      const on = !pick.every((c) => c.style.underline);
      for (let i = start; i < end; i++) chars[i].style.underline = on;
    } else if (command === "foreColor") {
      const color = normalizeHexColor(arg);
      if (!color) return false;
      for (let i = start; i < end; i++) chars[i].style.color = color;
    } else {
      for (let i = start; i < end; i++) chars[i].style = { ...base, color: normalizeHexColor(base.color) };
    }

    const markup = serializeRichRuns(charsToRuns(chars), { ...base, color: normalizeHexColor(base.color) });
    root.innerHTML = markupToHtml(markup, base);
    lastEmitted.current = markup;
    onChange(markup);
    selectOffsets(start, end);
    return true;
  };

  useImperativeHandle(ref, () => ({ applyToSelection, hasFocus }));

  const format = (command: FormatCommand, arg?: string) => {
    applyToSelection(command, arg, { useSaved: true });
  };

  const insertVariable = (key: string) => {
    const clean = key.trim().toLowerCase().replace(/[^a-z0-9_]+/g, "_").replace(/^_+|_+$/g, "");
    const root = rootRef.current;
    if (!clean || !root) return;
    root.focus();
    const sel = window.getSelection();
    if (sel) {
      const saved = savedRange.current;
      sel.removeAllRanges();
      if (saved && root.contains(saved.commonAncestorContainer)) {
        sel.addRange(saved);
      } else {
        const end = document.createRange();
        end.selectNodeContents(root);
        end.collapse(false);
        sel.addRange(end);
      }
    }
    document.execCommand("insertHTML", false, `${chipHtml(clean)}${ZWSP}`);
    setShowVars(false);
    setCustomKey("");
    emit();
  };

  const keepFocus = (e: React.MouseEvent) => e.preventDefault();

  const toolBtn =
    "p-1.5 rounded-md text-slate-600 hover:bg-white hover:text-sky-700 hover:shadow-xs transition-colors disabled:opacity-40";

  return (
    <div className="rounded-lg border border-slate-200 bg-slate-50 focus-within:border-sky-500 focus-within:bg-white">
      <div className="relative flex flex-wrap items-center gap-0.5 border-b border-slate-200 px-1 py-1">
        <button type="button" title="Bold selected words (Ctrl+B)" className={toolBtn} disabled={rawMode} onMouseDown={keepFocus} onClick={() => format("bold")}>
          <Bold size={13} />
        </button>
        <button type="button" title="Italic selected words (Ctrl+I)" className={toolBtn} disabled={rawMode} onMouseDown={keepFocus} onClick={() => format("italic")}>
          <Italic size={13} />
        </button>
        <button type="button" title="Underline selected words (Ctrl+U)" className={toolBtn} disabled={rawMode} onMouseDown={keepFocus} onClick={() => format("underline")}>
          <Underline size={13} />
        </button>
        <button
          type="button"
          title="Colour selected words"
          className={toolBtn}
          disabled={rawMode}
          onMouseDown={keepFocus}
          onClick={() => {
            setShowColors((v) => !v);
            setShowVars(false);
          }}
        >
          <Palette size={13} />
        </button>
        <button type="button" title="Clear formatting of selected words" className={toolBtn} disabled={rawMode} onMouseDown={keepFocus} onClick={() => format("removeFormat")}>
          <RemoveFormatting size={13} />
        </button>
        <span className="mx-1 h-4 w-px bg-slate-200" />
        <button
          type="button"
          title="Insert variable at cursor"
          className={`${toolBtn} flex items-center gap-1 text-[10px] font-bold`}
          disabled={rawMode}
          onMouseDown={keepFocus}
          onClick={() => {
            setShowVars((v) => !v);
            setShowColors(false);
          }}
        >
          <Braces size={13} /> Variable
        </button>
        <button
          type="button"
          title="Edit raw markup"
          className={`${toolBtn} ml-auto ${rawMode ? "bg-white text-sky-700 shadow-xs" : ""}`}
          onClick={() => {
            setRawMode((v) => !v);
            setShowVars(false);
            setShowColors(false);
            lastEmitted.current = null;
          }}
        >
          <Code2 size={13} />
        </button>

        {showColors && !rawMode && (
          <div className="absolute left-1 top-full z-30 mt-1 flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white p-2 shadow-lg">
            {SWATCHES.map((s) => (
              <button
                key={s.value}
                type="button"
                title={s.label}
                onMouseDown={keepFocus}
                onClick={() => {
                  format("foreColor", s.value);
                  setShowColors(false);
                }}
                className="h-5 w-5 rounded-full ring-1 ring-slate-300 hover:scale-110 transition-transform"
                style={{ backgroundColor: s.value }}
              />
            ))}
            <label title="Custom colour" className="relative h-5 w-5 cursor-pointer overflow-hidden rounded-full ring-1 ring-slate-300 bg-[conic-gradient(red,yellow,lime,cyan,blue,magenta,red)]">
              <input
                type="color"
                className="absolute inset-0 opacity-0 cursor-pointer"
                onChange={(e) => format("foreColor", e.target.value)}
              />
            </label>
          </div>
        )}

        {showVars && !rawMode && (
          <div className="absolute left-1 right-1 top-full z-30 mt-1 max-h-64 overflow-y-auto rounded-lg border border-slate-200 bg-white p-1.5 shadow-lg">
            <div className="grid grid-cols-2 gap-1">
              {variables.map((v) => (
                <button
                  key={v.key}
                  type="button"
                  onMouseDown={keepFocus}
                  onClick={() => insertVariable(v.key)}
                  className="rounded-md px-2 py-1 text-left hover:bg-sky-50"
                >
                  <div className="text-[11px] font-semibold text-slate-800">{v.label}</div>
                  <div className="font-mono text-[9px] text-sky-700">{`{{${v.key}}}`}</div>
                </button>
              ))}
            </div>
            <div className="mt-1.5 flex gap-1 border-t border-slate-100 pt-1.5">
              <input
                value={customKey}
                onChange={(e) => setCustomKey(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    insertVariable(customKey);
                  }
                }}
                placeholder="Custom Excel column, e.g. grade"
                className="min-w-0 flex-1 rounded-md border border-slate-200 px-2 py-1 font-mono text-[11px] focus:border-sky-500 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => insertVariable(customKey)}
                className="rounded-md bg-sky-600 px-2 text-[11px] font-bold text-white hover:bg-sky-700"
              >
                Add
              </button>
            </div>
          </div>
        )}
      </div>

      {rawMode ? (
        <textarea
          rows={5}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="block w-full resize-y bg-transparent p-2 font-mono text-[11px] leading-relaxed text-slate-900 focus:outline-none"
        />
      ) : (
        <div
          id={id}
          ref={rootRef}
          contentEditable
          suppressContentEditableWarning
          role="textbox"
          aria-multiline="true"
          data-placeholder={placeholder}
          onInput={emit}
          onBlur={emit}
          onMouseDown={(e) => {
            // Clicking (or double-clicking) a variable chip selects exactly that variable —
            // the browser would otherwise select the space next to the non-editable chip
            const chip = (e.target as HTMLElement).closest?.("[data-var]");
            const root = rootRef.current;
            const sel = window.getSelection();
            if (chip && root && root.contains(chip) && sel) {
              e.preventDefault();
              if (document.activeElement !== root) root.focus({ preventScroll: true });
              const range = document.createRange();
              range.selectNode(chip);
              sel.removeAllRanges();
              sel.addRange(range);
              savedRange.current = range.cloneRange();
            }
          }}
          onKeyDown={(e) => {
            const mod = e.ctrlKey || e.metaKey;
            const key = e.key.toLowerCase();
            if (mod && !e.shiftKey && (key === "b" || key === "i" || key === "u")) {
              e.preventDefault();
              format(key === "b" ? "bold" : key === "i" ? "italic" : "underline");
              return;
            }
            if (e.key === "Enter") {
              e.preventDefault();
              document.execCommand("insertLineBreak");
              emit();
            }
          }}
          onPaste={(e) => {
            e.preventDefault();
            const text = e.clipboardData.getData("text/plain");
            document.execCommand("insertText", false, text);
            emit();
          }}
          className="min-h-[84px] max-h-64 overflow-y-auto whitespace-pre-wrap break-words p-2 text-[13px] leading-relaxed outline-none empty:before:text-slate-400 empty:before:content-[attr(data-placeholder)]"
          style={{
            fontFamily: serif ? '"Times New Roman", Tinos, Georgia, serif' : '"Open Sans", Helvetica, Arial, sans-serif',
            fontWeight: base.bold ? 700 : 400,
            fontStyle: base.italic ? "italic" : "normal",
            textDecoration: base.underline ? "underline" : "none",
            color: base.color,
          }}
        />
      )}
      <div className="border-t border-slate-200 px-2 py-1 text-[9.5px] leading-snug text-slate-500">
        Select words or click a variable, then B / I / U / colour — only the selection changes. Enter = new line.
      </div>
    </div>
  );
}
