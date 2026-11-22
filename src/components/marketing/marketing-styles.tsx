/**
 * Marketing-only CSS (keyframes + a few effects Tailwind can't express inline).
 * Rendered once per marketing page; class names are prefixed `oq-` so they never collide with
 * the app's global utilities. Every animation here is transform/opacity only, and the global
 * prefers-reduced-motion rule in globals.css collapses them.
 */
const CSS = `
@keyframes oq-marquee { to { transform: translate3d(-50%, 0, 0); } }
.oq-marquee { animation: oq-marquee 46s linear infinite; }
.oq-marquee[data-paused="true"] { animation-play-state: paused; }

@keyframes oq-flow-x { from { transform: translateX(-100%); } to { transform: translateX(100%); } }
@keyframes oq-flow-y { from { transform: translateY(-100%); } to { transform: translateY(100%); } }
.oq-flow-x { animation: oq-flow-x 2.4s cubic-bezier(0.32, 0.72, 0, 1) infinite; }
.oq-flow-y { animation: oq-flow-y 2.4s cubic-bezier(0.32, 0.72, 0, 1) infinite; }

@keyframes oq-scan { 0%, 100% { transform: translateY(0); opacity: 0.9; } 50% { transform: translateY(var(--oq-scan, 48px)); opacity: 1; } }
.oq-scan { animation: oq-scan 3s ease-in-out infinite; }

@keyframes oq-tilt-in {
  from { opacity: 0; transform: perspective(1800px) rotateX(16deg) translateY(48px) scale(0.97); }
  to { opacity: 1; transform: perspective(1800px) rotateX(0deg) translateY(0) scale(1); }
}
.oq-tilt-in { transform-origin: 50% 0%; animation: oq-tilt-in 1.3s cubic-bezier(0.32, 0.72, 0, 1) 0.25s both; }

@keyframes oq-blink { 0%, 100% { opacity: 1; } 50% { opacity: 0; } }
.oq-blink { animation: oq-blink 1.1s steps(1) infinite; }

@keyframes oq-ping { 0% { transform: scale(1); opacity: 0.7; } 80%, 100% { transform: scale(2.4); opacity: 0; } }
.oq-ping { animation: oq-ping 2s cubic-bezier(0, 0, 0.2, 1) infinite; }

/* Timeline draw-in: the line scales in once its [data-reveal] ancestor is revealed. */
.oq-draw-x { transform: scaleX(0); transform-origin: left center; transition: transform 1.6s cubic-bezier(0.32, 0.72, 0, 1) 0.3s; }
.oq-draw-y { transform: scaleY(0); transform-origin: center top; transition: transform 1.6s cubic-bezier(0.32, 0.72, 0, 1) 0.3s; }
[data-reveal="in"] .oq-draw-x { transform: scaleX(1); }
[data-reveal="in"] .oq-draw-y { transform: scaleY(1); }
.oq-light { opacity: 0; transition: opacity 0.8s ease; transition-delay: var(--oq-d, 0ms); }
[data-reveal="in"] .oq-light { opacity: 1; }

/* Spotlight card: a soft glow + glowing hairline that follow the pointer (vars set by <Spotlight>). */
.oq-spot { position: relative; isolation: isolate; }
.oq-spot::before,
.oq-spot::after {
  content: "";
  position: absolute;
  inset: 0;
  border-radius: inherit;
  pointer-events: none;
  opacity: 0;
  transition: opacity 0.5s ease;
}
.oq-spot::before {
  z-index: -1;
  background: radial-gradient(460px circle at var(--mx, 50%) var(--my, 0%), rgb(10 92 230 / 0.09), transparent 45%);
}
.oq-spot::after {
  padding: 1px;
  background: radial-gradient(280px circle at var(--mx, 50%) var(--my, 0%), rgb(0 140 255 / 0.65), transparent 50%);
  -webkit-mask: linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0);
  -webkit-mask-composite: xor;
  mask-composite: exclude;
}
.dark .oq-spot::before {
  background: radial-gradient(460px circle at var(--mx, 50%) var(--my, 0%), rgb(47 125 255 / 0.16), transparent 45%);
}
.dark .oq-spot::after {
  background: radial-gradient(280px circle at var(--mx, 50%) var(--my, 0%), rgb(92 170 255 / 0.8), transparent 50%);
}
.oq-spot:hover::before,
.oq-spot:hover::after,
.oq-spot:focus-within::before,
.oq-spot:focus-within::after { opacity: 1; }

/* Edge fade for horizontally scrolling strips. */
.oq-fade-x {
  -webkit-mask-image: linear-gradient(to right, transparent, #000 12%, #000 88%, transparent);
  mask-image: linear-gradient(to right, transparent, #000 12%, #000 88%, transparent);
}
`;

export function MarketingStyles() {
  return <style dangerouslySetInnerHTML={{ __html: CSS }} />;
}
