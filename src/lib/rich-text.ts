/**
 * Shared rich-text markup used by certificate text elements.
 *
 * Markup is plain text with a small set of inline tags plus mustache variables:
 *   <b>..</b> / <strong>..</strong>   bold
 *   <i>..</i> / <em>..</em>           italic
 *   <u>..</u>                         underline
 *   <color=#rrggbb>..</color>         text color
 *   <blue>..</blue>                   brand blue + bold (legacy)
 *   <gold>..</gold>                   brand gold + bold (legacy)
 *   {{variable_key}}                  replaced with recipient data at render time
 *   "\n" (or <br>)                    line break
 *
 * Tags may be nested. Unknown tags and stray "<" characters are kept as literal text,
 * so recipient data containing "<" never breaks rendering.
 *
 * This module has no browser or Node dependencies so it can run in the template
 * editor, the certificates page previews and the server-side PDF/PNG engine.
 */

export const BRAND_BLUE = "#03046e";
export const BRAND_GOLD = "#c59b27";

export interface RunStyle {
  bold: boolean;
  italic: boolean;
  underline: boolean;
  color: string;
}

export interface RichRun extends RunStyle {
  text: string;
}

type TagName = "b" | "normal" | "i" | "u" | "color" | "blue" | "gold";

const TAG_ALIASES: Record<string, TagName> = {
  b: "b",
  strong: "b",
  // Regular weight inside an element whose base style is bold
  normal: "normal",
  i: "i",
  em: "i",
  u: "u",
  color: "color",
  blue: "blue",
  gold: "gold",
};

const TOKEN_REGEX = /<\/?([a-zA-Z]+)(?:\s*=\s*"?(#[0-9a-fA-F]{3,8})"?)?\s*\/?>/g;

export function normalizeHexColor(color: string | undefined | null): string {
  if (!color) return "";
  const c = color.trim().toLowerCase();
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/.exec(c);
  if (hex) {
    if (hex[1].length === 3) {
      return "#" + hex[1].split("").map((ch) => ch + ch).join("");
    }
    return c;
  }
  const rgbMatch = /^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/.exec(c);
  if (rgbMatch) {
    return (
      "#" +
      [rgbMatch[1], rgbMatch[2], rgbMatch[3]]
        .map((v) => Math.max(0, Math.min(255, Number(v))).toString(16).padStart(2, "0"))
        .join("")
    );
  }
  return c;
}

function sameStyle(a: RunStyle, b: RunStyle): boolean {
  return (
    a.bold === b.bold &&
    a.italic === b.italic &&
    a.underline === b.underline &&
    normalizeHexColor(a.color) === normalizeHexColor(b.color)
  );
}

function pushRun(runs: RichRun[], text: string, style: RunStyle) {
  if (!text) return;
  const last = runs[runs.length - 1];
  if (last && last.text !== "\n" && text !== "\n" && sameStyle(last, style)) {
    last.text += text;
  } else {
    runs.push({ text, ...style });
  }
}

/**
 * Parse markup into styled runs. Newlines become their own run with text "\n".
 */
export function parseRichText(markup: string, base: RunStyle): RichRun[] {
  const runs: RichRun[] = [];
  const stack: { tag: TagName; style: RunStyle }[] = [];
  const current = (): RunStyle => (stack.length ? stack[stack.length - 1].style : base);

  const emitText = (text: string) => {
    if (!text) return;
    const parts = text.replace(/\r\n?/g, "\n").split("\n");
    parts.forEach((part, idx) => {
      if (idx > 0) runs.push({ text: "\n", ...current() });
      pushRun(runs, part, current());
    });
  };

  const source = String(markup ?? "");
  let lastIndex = 0;
  TOKEN_REGEX.lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = TOKEN_REGEX.exec(source)) !== null) {
    const raw = match[0];
    const name = match[1].toLowerCase();
    const isClosing = raw.startsWith("</");

    if (name === "br") {
      emitText(source.slice(lastIndex, match.index));
      runs.push({ text: "\n", ...current() });
      lastIndex = match.index + raw.length;
      continue;
    }

    const tag = TAG_ALIASES[name];
    if (!tag) continue; // unknown tag: leave as literal text

    emitText(source.slice(lastIndex, match.index));
    lastIndex = match.index + raw.length;

    if (isClosing) {
      // Pop back to the most recent matching open tag (tolerates sloppy nesting)
      for (let s = stack.length - 1; s >= 0; s--) {
        if (stack[s].tag === tag) {
          stack.splice(s);
          break;
        }
      }
      continue;
    }

    const parent = current();
    const next: RunStyle = { ...parent };
    if (tag === "b") next.bold = true;
    else if (tag === "normal") next.bold = false;
    else if (tag === "i") next.italic = true;
    else if (tag === "u") next.underline = true;
    else if (tag === "blue") {
      next.color = BRAND_BLUE;
      next.bold = true;
    } else if (tag === "gold") {
      next.color = BRAND_GOLD;
      next.bold = true;
    } else if (tag === "color") {
      const col = normalizeHexColor(match[2]);
      if (col) next.color = col;
    }
    stack.push({ tag, style: next });
  }

  emitText(source.slice(lastIndex));
  return runs;
}

/** Remove all formatting tags, keeping text, variables and line breaks. */
export function stripRichText(markup: string): string {
  return parseRichText(markup, { bold: false, italic: false, underline: false, color: "#000000" })
    .map((r) => r.text)
    .join("");
}

/**
 * Serialize styled runs back into markup. Styles are expressed relative to `base`
 * (e.g. bold runs inside a bold element need no <b> tag).
 */
export function serializeRichRuns(runs: RichRun[], base: RunStyle): string {
  const baseColor = normalizeHexColor(base.color);
  let out = "";
  for (const run of runs) {
    if (run.text === "\n") {
      out += "\n";
      continue;
    }
    if (!run.text) continue;
    let text = run.text;
    const color = normalizeHexColor(run.color);
    const needsColor = !!color && color !== baseColor;
    let needsBold = run.bold && !base.bold;
    const needsNormal = !run.bold && base.bold;

    if (run.underline && !base.underline) text = `<u>${text}</u>`;
    if (run.italic && !base.italic) text = `<i>${text}</i>`;

    if (needsColor && run.bold && color === BRAND_BLUE) {
      text = `<blue>${text}</blue>`;
      needsBold = false;
    } else if (needsColor && run.bold && color === BRAND_GOLD) {
      text = `<gold>${text}</gold>`;
      needsBold = false;
    } else {
      if (needsBold) text = `<b>${text}</b>`;
      if (needsColor) text = `<color=${color}>${text}</color>`;
      needsBold = false;
    }
    if (needsNormal) text = `<normal>${text}</normal>`;
    out += text;
  }
  return out;
}

/** Replace {{key}} placeholders. Missing values resolve to `fallback(key)`. */
export function resolveVariables(
  markup: string,
  data: Record<string, unknown>,
  fallback: (key: string) => string = () => ""
): string {
  return String(markup ?? "").replace(/\{\{\s*(\w+)\s*\}\}/g, (_, key: string) => {
    const val = data[key];
    if (val === undefined || val === null || String(val).trim() === "") return fallback(key);
    // Escape "<" in data so it can never be interpreted as a formatting tag
    return String(val).replace(/</g, "‹").replace(/>/g, "›");
  });
}

/** Extract unique {{variable}} keys from markup in order of appearance. */
export function extractVariableKeys(markup: string): string[] {
  const keys: string[] = [];
  for (const m of String(markup ?? "").matchAll(/\{\{\s*(\w+)\s*\}\}/g)) {
    if (!keys.includes(m[1])) keys.push(m[1]);
  }
  return keys;
}

// ---------------------------------------------------------------------------
// Layout: rich-aware word wrapping shared by the server engine
// ---------------------------------------------------------------------------

export interface LaidOutFragment extends RunStyle {
  text: string;
}

export type LaidOutLine = LaidOutFragment[];

export type MeasureFn = (text: string, style: RunStyle, fontSize: number) => number;

interface Token {
  fragments: LaidOutFragment[];
  isSpace: boolean;
}

function tokenizeParagraph(runs: RichRun[]): Token[] {
  const tokens: Token[] = [];
  let current: Token | null = null;
  for (const run of runs) {
    const pieces = run.text.split(/(\s+)/);
    for (const piece of pieces) {
      if (!piece) continue;
      const isSpace = /^\s+$/.test(piece);
      const frag: LaidOutFragment = {
        text: isSpace ? " " : piece,
        bold: run.bold,
        italic: run.italic,
        underline: run.underline,
        color: run.color,
      };
      if (current && current.isSpace === isSpace) {
        if (!isSpace) current.fragments.push(frag);
      } else {
        current = { fragments: [frag], isSpace };
        tokens.push(current);
      }
    }
  }
  return tokens;
}

function mergeFragments(line: LaidOutFragment[]): LaidOutLine {
  const merged: LaidOutFragment[] = [];
  for (const f of line) {
    const last = merged[merged.length - 1];
    if (last && sameStyle(last, f)) last.text += f.text;
    else merged.push({ ...f });
  }
  return merged;
}

/** Split runs into paragraphs at "\n" runs. */
export function splitParagraphs(runs: RichRun[]): RichRun[][] {
  const paragraphs: RichRun[][] = [[]];
  for (const run of runs) {
    if (run.text === "\n") paragraphs.push([]);
    else paragraphs[paragraphs.length - 1].push(run);
  }
  return paragraphs;
}

export function paragraphIsBlank(paragraph: RichRun[]): boolean {
  return paragraph.every((r) => !r.text.trim());
}

/**
 * Lay out paragraphs into lines at a given font size. With wordWrap=false each
 * paragraph is exactly one line.
 */
export function layoutParagraphs(
  paragraphs: RichRun[][],
  measure: MeasureFn,
  fontSize: number,
  maxWidth: number,
  wordWrap: boolean
): LaidOutLine[] {
  const lines: LaidOutLine[] = [];
  const widthOf = (frags: LaidOutFragment[]) =>
    frags.reduce((sum, f) => sum + measure(f.text, f, fontSize), 0);

  for (const paragraph of paragraphs) {
    const tokens = tokenizeParagraph(paragraph);
    // trim leading/trailing whitespace tokens
    while (tokens.length && tokens[0].isSpace) tokens.shift();
    while (tokens.length && tokens[tokens.length - 1].isSpace) tokens.pop();

    if (tokens.length === 0) {
      lines.push([]);
      continue;
    }

    if (!wordWrap) {
      lines.push(mergeFragments(tokens.flatMap((t) => t.fragments)));
      continue;
    }

    let line: LaidOutFragment[] = [];
    let lineWidth = 0;
    let pendingSpace: LaidOutFragment | null = null;

    for (const token of tokens) {
      if (token.isSpace) {
        pendingSpace = token.fragments[0];
        continue;
      }
      const tokenWidth = widthOf(token.fragments);
      const spaceWidth = pendingSpace && line.length ? measure(" ", pendingSpace, fontSize) : 0;

      if (line.length && lineWidth + spaceWidth + tokenWidth > maxWidth) {
        lines.push(mergeFragments(line));
        line = [...token.fragments];
        lineWidth = tokenWidth;
      } else {
        if (pendingSpace && line.length) {
          line.push(pendingSpace);
          lineWidth += spaceWidth;
        }
        line.push(...token.fragments);
        lineWidth += tokenWidth;
      }
      pendingSpace = null;
    }
    if (line.length) lines.push(mergeFragments(line));
  }

  // Drop leading/trailing blank lines, collapse runs of blank lines into one
  while (lines.length && lines[0].length === 0) lines.shift();
  while (lines.length && lines[lines.length - 1].length === 0) lines.pop();
  return lines.filter((l, idx) => l.length > 0 || lines[idx - 1]?.length !== 0);
}

export interface FitOptions {
  fontSize: number;
  minFontSize: number;
  maxWidth: number;
  maxHeight: number;
  lineHeight: number; // multiplier
  maxLines: number; // Infinity for unlimited
  wordWrap: boolean;
  autoShrink: boolean;
}

export interface FitResult {
  lines: LaidOutLine[];
  fontSize: number;
  overflow: boolean;
  shrunk: boolean;
  wrapped: boolean;
}

/**
 * Find the largest font size (down to minFontSize) at which the text fits the box,
 * wrapping words while preserving every run's formatting.
 */
export function fitRichText(runs: RichRun[], measure: MeasureFn, opts: FitOptions): FitResult {
  const paragraphs = splitParagraphs(runs);
  const paragraphCount = paragraphs.filter((p) => !paragraphIsBlank(p)).length;
  const maxLines = Math.max(opts.maxLines, paragraphCount, 1);

  const fits = (lines: LaidOutLine[], size: number) => {
    const widest = Math.max(
      0,
      ...lines.map((l) => l.reduce((s, f) => s + measure(f.text, f, size), 0))
    );
    if (widest > opts.maxWidth + 0.5) return false;
    if (lines.length > maxLines) return false;
    if (lines.length > 1 && opts.maxHeight > 0) {
      const textHeight = (lines.length - 1) * size * opts.lineHeight + size;
      if (textHeight > opts.maxHeight * 1.08 + 1) return false;
    }
    return true;
  };

  const initial = layoutParagraphs(paragraphs, measure, opts.fontSize, opts.maxWidth, opts.wordWrap);
  const wrappedAt = (lines: LaidOutLine[]) => lines.length > paragraphs.length;

  if (fits(initial, opts.fontSize) || !opts.autoShrink) {
    return {
      lines: initial,
      fontSize: opts.fontSize,
      overflow: !fits(initial, opts.fontSize),
      shrunk: false,
      wrapped: wrappedAt(initial),
    };
  }

  const floor = Math.min(opts.minFontSize, opts.fontSize);
  let size = opts.fontSize;
  let lines = initial;
  while (size > floor) {
    size = Math.max(floor, Math.round((size - 0.5) * 10) / 10);
    lines = layoutParagraphs(paragraphs, measure, size, opts.maxWidth, opts.wordWrap);
    if (fits(lines, size)) {
      return { lines, fontSize: size, overflow: false, shrunk: true, wrapped: wrappedAt(lines) };
    }
  }

  // Still does not fit at the minimum size: force wrapping so nothing spills sideways
  if (!opts.wordWrap) {
    lines = layoutParagraphs(paragraphs, measure, size, opts.maxWidth, true);
  }
  return { lines, fontSize: size, overflow: true, shrunk: size < opts.fontSize, wrapped: wrappedAt(lines) };
}
