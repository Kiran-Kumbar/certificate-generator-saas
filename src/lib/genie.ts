/**
 * macOS "Genie" open effect: the page pours out of the clicked sidebar item
 * through a curved funnel, like a window coming out of the Dock.
 *
 * The funnel is an animated clip-path path() whose top and bottom edges are
 * S-curves from a narrow "neck" at the sidebar edge to the page body. The body
 * stretches out horizontally first, then opens vertically, then the neck widens
 * until the shape is a plain rectangle. A light scale + blur sells the squeeze.
 */

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const easeOut = (t: number) => 1 - Math.pow(1 - t, 3);
const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const r1 = (v: number) => Math.round(v * 10) / 10;

let pathSupport: boolean | null = null;
function supportsPathClip() {
  if (pathSupport === null) {
    pathSupport =
      typeof CSS !== "undefined" &&
      typeof CSS.supports === "function" &&
      CSS.supports("clip-path", "path('M0 0 L1 0 L1 1 Z')") &&
      typeof Element !== "undefined" &&
      typeof Element.prototype.animate === "function";
  }
  return pathSupport;
}

/**
 * Plays the genie effect on `el`, pouring out of the viewport point `originY`
 * at the element's left edge. Returns false when the browser can't do it, so the
 * caller can fall back to a simpler animation.
 */
export function playGenie(el: HTMLElement, originY: number, duration = 640): boolean {
  if (!supportsPathClip()) return false;
  const rect = el.getBoundingClientRect();
  const W = rect.width;
  const H = rect.height;
  if (W < 40 || H < 40) return false;

  // Only the on-screen band matters; the rest is off-screen anyway.
  const vt = Math.max(0, -rect.top);
  const vb = Math.min(H, window.innerHeight - rect.top);
  if (vb - vt < 40) return false;
  const cy = Math.max(vt + 24, Math.min(originY - rect.top, vb - 24));
  const neck = 18;

  const STEPS = 28;
  const frames: Keyframe[] = [];
  for (let i = 0; i <= STEPS; i++) {
    const p = i / STEPS;
    const reach = easeOut(clamp01(p / 0.72)); // body stretches away from the sidebar
    const open = easeInOut(clamp01((p - 0.05) / 0.7)); // far end opens vertically
    const neckOpen = easeInOut(clamp01((p - 0.28) / 0.72)); // funnel neck widens last

    const last = i === STEPS;
    const top = last ? 0 : vt;
    const bottom = last ? H : vb;

    // Funnel in on-screen coordinates (relative to the element's untransformed box).
    const R = lerp(W * 0.12, W, reach); // leading (far) edge of the page body
    const rt = lerp(cy - 40, top, open);
    const rb = lerp(cy + 40, bottom, open);
    const nt = lerp(cy - neck, top, neckOpen);
    const nb = lerp(cy + neck, bottom, neckOpen);
    const F = Math.min(R, R * lerp(0.9, 0, neckOpen)); // length of the curved flare
    const k = F * 0.5;

    // The page itself slides out of the neck (far edge first) and is squeezed
    // vertically to the body's height, so the content visibly pours through.
    const sy = Math.max(0.04, (rb - rt) / (bottom - top));
    const tx = R - W;
    const ty = rt - top * sy;
    // Map screen points into the element's local space (clip-path is applied pre-transform).
    const X = (x: number) => r1(x - tx);
    const Y = (y: number) => r1((y - ty) / sy);

    const path = last
      ? `M 0 0 C 0 0, 0 0, 0 0 L ${r1(W)} 0 L ${r1(W)} ${r1(H)} L 0 ${r1(H)} C 0 ${r1(H)}, 0 ${r1(H)}, 0 ${r1(H)} Z`
      : `M ${X(0)} ${Y(nt)} C ${X(k)} ${Y(nt)}, ${X(k)} ${Y(rt)}, ${X(F)} ${Y(rt)} ` +
        `L ${X(R)} ${Y(rt)} L ${X(R)} ${Y(rb)} L ${X(F)} ${Y(rb)} ` +
        `C ${X(k)} ${Y(rb)}, ${X(k)} ${Y(nb)}, ${X(0)} ${Y(nb)} Z`;

    const blur = (1 - reach) * 4;

    frames.push({
      offset: p,
      clipPath: `path('${path}')`,
      transform: last ? "none" : `translate(${r1(tx)}px, ${r1(ty)}px) scale(1, ${sy.toFixed(4)})`,
      filter: blur > 0.05 ? `blur(${blur.toFixed(2)}px)` : "none",
      opacity: clamp01(p / 0.15),
    });
  }

  // A persistent element (the desktop window) may still be mid-genie from a fast double click.
  for (const a of el.getAnimations()) if (a.id === "genie" || a.id === "genie-shadow") a.cancel();

  el.style.transformOrigin = "0px 0px";
  el.style.willChange = "clip-path, transform, filter";
  const anim = el.animate(frames, { id: "genie", duration, easing: "linear", fill: "backwards" });
  const done = () => {
    el.style.willChange = "";
    el.style.transformOrigin = "";
  };
  anim.addEventListener("finish", () => {
    done();
    // The clip hid the element's drop shadow during the pour; ease it in instead of popping.
    const shadow = getComputedStyle(el).boxShadow;
    if (shadow && shadow !== "none") {
      el.animate([{ boxShadow: "none" }, { boxShadow: shadow }], { id: "genie-shadow", duration: 280, easing: "ease-out" });
    }
  });
  anim.addEventListener("cancel", done);
  return true;
}
