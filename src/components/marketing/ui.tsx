import type { LucideIcon } from "lucide-react";

/*
 * Shared marketing building blocks. Plain (server-safe) components, so both server pages and
 * client components like the login form can use them.
 *
 * Note on colours: in dark mode the Tailwind `white` token becomes the navy card colour, so
 * anything that must stay literally white uses `#fff` arbitrary values instead of `white`.
 */

/** Brand gradient button. White text on #1F6EF5→#0A55D6 stays ≥4.6:1. Callers add size + rounding. */
export const primaryButton =
  "group/btn relative isolate inline-flex items-center justify-center gap-2 overflow-hidden " +
  "bg-[linear-gradient(180deg,#1F6EF5_0%,#0A55D6_100%)] font-medium text-white " +
  "shadow-[0_0_0_1px_rgb(8_72_200/0.9),0_10px_30px_-10px_rgb(10_92_230/0.85),inset_0_1px_0_rgb(255_255_255/0.22)] " +
  "transition-transform duration-300 ease-apple hover:-translate-y-0.5 active:translate-y-0 " +
  "disabled:pointer-events-none disabled:opacity-70";

/** Quiet glassy button that adapts to both themes. */
export const secondaryButton =
  "inline-flex items-center justify-center gap-2 rounded-full border border-slate-900/10 bg-white/70 font-medium text-slate-900 " +
  "shadow-[0_1px_2px_rgb(15_23_42/0.05)] backdrop-blur transition-[transform,background-color] duration-300 ease-apple " +
  "hover:-translate-y-0.5 hover:bg-white dark:border-[#fff]/10 dark:bg-[#fff]/[0.04] dark:hover:bg-[#fff]/[0.08]";

/** Light sweep across a button on hover. Place as the first child of a `primaryButton`. */
export function Shine() {
  return (
    <span
      aria-hidden="true"
      className="pointer-events-none absolute inset-y-0 left-0 -z-10 w-1/3 -translate-x-[160%] skew-x-[-20deg] bg-gradient-to-r from-transparent via-[#fff]/35 to-transparent transition-transform duration-[900ms] ease-apple group-hover/btn:translate-x-[360%]"
    />
  );
}

/** Small pill above section titles. */
export function Eyebrow({ icon: Icon, children }: { icon?: LucideIcon; children: React.ReactNode }) {
  return (
    <p className="inline-flex items-center gap-2 rounded-full border border-sky-600/15 bg-sky-50/80 px-3 py-1 text-[13px] font-medium text-sky-700 shadow-[0_1px_2px_rgb(10_92_230/0.06)] backdrop-blur dark:border-[#5C9BFF]/20 dark:bg-[#2F7DFF]/10 dark:text-[#9CC3FF]">
      {Icon && <Icon aria-hidden="true" className="h-3.5 w-3.5" />}
      {children}
    </p>
  );
}

/** Gradient headline text, tuned per theme so it keeps ≥3:1 as large text. */
export const gradientText =
  "bg-[linear-gradient(100deg,#0A3FC2_0%,#0A5CE6_35%,#0284D8_65%,#0A3FC2_100%)] bg-[length:200%_auto] bg-clip-text text-transparent animate-gradient-x " +
  "dark:bg-[linear-gradient(100deg,#5C9BFF_0%,#00A8FF_35%,#9BE3FF_65%,#5C9BFF_100%)]";

/** A thin glowing divider between sections. */
export function GlowDivider() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none mx-auto h-px max-w-5xl bg-gradient-to-r from-transparent via-slate-900/10 to-transparent dark:via-[#5C9BFF]/35"
    />
  );
}
