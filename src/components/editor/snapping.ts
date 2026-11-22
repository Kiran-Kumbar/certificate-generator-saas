/**
 * Pure geometry helpers for the template editor canvas (all values in document points).
 * Smart snapping lines up an element's edges / centre with the page and with other elements.
 */

export type Box = { x: number; y: number; width: number; height: number };
export type PageSize = { width: number; height: number };
export type ResizeHandle = "n" | "s" | "e" | "w" | "ne" | "nw" | "se" | "sw";

export type Guide = {
  axis: "x" | "y"; // "x" = vertical line at x = pos, "y" = horizontal line at y = pos
  pos: number;
  from: number;
  to: number;
  kind: "page" | "element";
};

export const MIN_WIDTH = 10;
export const MIN_HEIGHT = 6;

const r2 = (v: number) => Math.round(v * 100) / 100;
const xLines = (b: Box) => [b.x, b.x + b.width / 2, b.x + b.width];
const yLines = (b: Box) => [b.y, b.y + b.height / 2, b.y + b.height];

function targetLines(targets: Box[], page: PageSize) {
  return {
    x: [0, page.width / 2, page.width, ...targets.flatMap(xLines)],
    y: [0, page.height / 2, page.height, ...targets.flatMap(yLines)],
  };
}

/** Smallest correction that moves one of `candidates` onto one of `targets`, or null. */
function bestDelta(candidates: number[], targets: number[], threshold: number): number | null {
  let best: number | null = null;
  for (const c of candidates) {
    for (const t of targets) {
      const d = t - c;
      if (Math.abs(d) <= threshold && (best === null || Math.abs(d) < Math.abs(best))) best = d;
    }
  }
  return best;
}

/** Snap a moving box (edges + centre) to the page and other boxes. Unsnapped axes round to whole points. */
export function snapMove(box: Box, targets: Box[], page: PageSize, threshold: number): Box {
  const lines = targetLines(targets, page);
  const dx = bestDelta(xLines(box), lines.x, threshold);
  const dy = bestDelta(yLines(box), lines.y, threshold);
  return {
    ...box,
    x: dx === null ? Math.round(box.x) : r2(box.x + dx),
    y: dy === null ? Math.round(box.y) : r2(box.y + dy),
  };
}

/** Snap only the edges being dragged by a resize handle. */
export function snapResize(
  box: Box,
  handle: ResizeHandle,
  targets: Box[],
  page: PageSize,
  threshold: number
): Box {
  const lines = targetLines(targets, page);
  let { x, y, width, height } = box;
  if (handle.includes("e")) {
    const d = bestDelta([x + width], lines.x, threshold);
    width = d === null ? Math.round(x + width) - x : width + d;
  }
  if (handle.includes("w")) {
    const right = x + width;
    const d = bestDelta([x], lines.x, threshold);
    x = d === null ? Math.round(x) : x + d;
    width = right - x;
  }
  if (handle.includes("s")) {
    const d = bestDelta([y + height], lines.y, threshold);
    height = d === null ? Math.round(y + height) - y : height + d;
  }
  if (handle.includes("n")) {
    const bottom = y + height;
    const d = bestDelta([y], lines.y, threshold);
    y = d === null ? Math.round(y) : y + d;
    height = bottom - y;
  }
  return { x: r2(x), y: r2(y), width: r2(Math.max(MIN_WIDTH, width)), height: r2(Math.max(MIN_HEIGHT, height)) };
}

/** New box for a resize drag of (dx, dy) points. `keepAspect` locks the ratio on corner handles. */
export function resizeBox(start: Box, handle: ResizeHandle, dx: number, dy: number, keepAspect: boolean): Box {
  let { x, y, width: w, height: h } = start;
  if (handle.includes("e")) w = start.width + dx;
  if (handle.includes("w")) w = start.width - dx;
  if (handle.includes("s")) h = start.height + dy;
  if (handle.includes("n")) h = start.height - dy;

  if (keepAspect && handle.length === 2 && start.height > 0) {
    const ratio = start.width / start.height;
    if (w / Math.max(h, 0.01) > ratio) h = w / ratio;
    else w = h * ratio;
  }
  w = Math.max(MIN_WIDTH, w);
  h = Math.max(MIN_HEIGHT, h);
  if (handle.includes("w")) x = start.x + start.width - w;
  if (handle.includes("n")) y = start.y + start.height - h;
  return { x, y, width: w, height: h };
}

/** Keep a moved box fully on the page. */
export function clampMove(box: Box, page: PageSize): Box {
  return {
    ...box,
    x: Math.min(Math.max(0, box.x), Math.max(0, page.width - box.width)),
    y: Math.min(Math.max(0, box.y), Math.max(0, page.height - box.height)),
  };
}

/** Trim a resized box to the page edges. */
export function clampResize(box: Box, page: PageSize): Box {
  let { x, y, width, height } = box;
  if (x < 0) {
    width += x;
    x = 0;
  }
  if (y < 0) {
    height += y;
    y = 0;
  }
  if (x + width > page.width) width = page.width - x;
  if (y + height > page.height) height = page.height - y;
  return { x: r2(x), y: r2(y), width: r2(Math.max(MIN_WIDTH, width)), height: r2(Math.max(MIN_HEIGHT, height)) };
}

/** Guide lines for every edge / centre of `box` that lines up with the page or another box. */
export function computeGuides(box: Box, targets: Box[], page: PageSize): Guide[] {
  const EPS = 0.5;
  const map = new Map<string, Guide>();
  const add = (g: Guide) => {
    const key = `${g.axis}:${g.kind}:${Math.round(g.pos * 10)}`;
    const prev = map.get(key);
    if (prev) {
      prev.from = Math.min(prev.from, g.from);
      prev.to = Math.max(prev.to, g.to);
    } else {
      map.set(key, { ...g });
    }
  };

  for (const bx of xLines(box)) {
    for (const p of [0, page.width / 2, page.width]) {
      if (Math.abs(bx - p) < EPS) add({ axis: "x", pos: p, from: 0, to: page.height, kind: "page" });
    }
    for (const t of targets) {
      for (const tx of xLines(t)) {
        if (Math.abs(bx - tx) < EPS) {
          add({
            axis: "x",
            pos: tx,
            from: Math.min(box.y, t.y),
            to: Math.max(box.y + box.height, t.y + t.height),
            kind: "element",
          });
        }
      }
    }
  }
  for (const by of yLines(box)) {
    for (const p of [0, page.height / 2, page.height]) {
      if (Math.abs(by - p) < EPS) add({ axis: "y", pos: p, from: 0, to: page.width, kind: "page" });
    }
    for (const t of targets) {
      for (const ty of yLines(t)) {
        if (Math.abs(by - ty) < EPS) {
          add({
            axis: "y",
            pos: ty,
            from: Math.min(box.x, t.x),
            to: Math.max(box.x + box.width, t.x + t.width),
            kind: "element",
          });
        }
      }
    }
  }
  return [...map.values()];
}
