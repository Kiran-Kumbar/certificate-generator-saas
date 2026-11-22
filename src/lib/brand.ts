import type { CSSProperties } from "react";

/* ------------------------------------------------------------------ */
/* Tenant colour theming                                               */
/* ------------------------------------------------------------------ */

const HEX_RE = /^#[0-9a-f]{6}$/i;

function luminance(hex: string): number {
  const v = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const [r, g, b] = v.map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/**
 * CSS variables that re-tint the `sky` scale (used as the app's primary scale) to a tenant's
 * colour. Colours too light for white text keep the Onqeva default so buttons stay readable.
 *
 * Emits two scales: `--tl-*` (light theme) and `--td-*` (dark theme). globals.css maps them
 * onto `--color-sky-*` for any element carrying them, picking the set for the active theme.
 */
export function brandStyle(primary?: string, accent?: string): CSSProperties {
  if (!primary || !HEX_RE.test(primary) || luminance(primary) > 0.42) return {};
  const mix = (pct: number, base: string) => `color-mix(in oklab, ${primary} ${pct}%, ${base})`;
  const style: Record<string, string> = {
    "--brand": primary,
    "--brand-accent": accent && HEX_RE.test(accent) ? accent : primary,
    "--ring": primary,
    "--tl-50": mix(7, "white"),
    "--tl-100": mix(14, "white"),
    "--tl-200": mix(28, "white"),
    "--tl-300": mix(48, "white"),
    "--tl-400": mix(70, "white"),
    "--tl-500": mix(88, "white"),
    "--tl-600": primary,
    "--tl-700": mix(82, "black"),
    "--tl-800": mix(66, "black"),
    "--tl-900": mix(52, "black"),
    "--tl-950": mix(36, "black"),
    "--td-50": mix(14, "transparent"),
    "--td-100": mix(22, "transparent"),
    "--td-200": mix(34, "transparent"),
    "--td-300": mix(70, "black"),
    "--td-400": mix(65, "white"),
    "--td-500": mix(85, "white"),
    "--td-600": mix(90, "white"),
    "--td-700": mix(50, "white"),
    "--td-800": mix(34, "white"),
    "--td-900": mix(18, "white"),
    "--td-950": mix(8, "white"),
  };
  return style as CSSProperties;
}

export function initialsOf(name: string): string {
  return (
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase())
      .join("") || "?"
  );
}
