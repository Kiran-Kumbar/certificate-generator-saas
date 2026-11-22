import Image from "next/image";
import Link from "next/link";

/**
 * Onqeva logo + wordmark.
 * `tone="light"` is for always-dark brand panels (white wordmark); the default adapts to the theme.
 * The mark picks up a soft electric-blue halo in dark mode and tilts slightly on hover.
 */
export function BrandMark({
  tone = "dark",
  priority = false,
  className = "",
}: {
  tone?: "dark" | "light";
  priority?: boolean;
  className?: string;
}) {
  const light = tone === "light";
  return (
    <Link
      href="/"
      className={`group/brand inline-flex min-h-11 items-center gap-2.5 rounded-lg ${className}`}
      aria-label="Onqeva home"
    >
      <span className="relative flex h-8 w-8 items-center justify-center">
        <span
          aria-hidden="true"
          className={`pointer-events-none absolute -inset-1.5 rounded-full bg-[radial-gradient(closest-side,rgb(0_168_255/0.55),transparent)] transition-opacity duration-500 group-hover/brand:opacity-100 ${
            light ? "opacity-70" : "opacity-0 dark:opacity-60"
          }`}
        />
        <Image
          src="/onqeva-logo.png"
          alt=""
          width={80}
          height={74}
          preload={priority}
          className="relative h-full w-full object-contain transition-transform duration-500 ease-apple group-hover/brand:-rotate-6 group-hover/brand:scale-105"
        />
      </span>
      <span
        className={`text-[17px] font-semibold tracking-tight ${
          light ? "text-[#fff]" : "text-slate-900"
        }`}
      >
        Onqeva
      </span>
    </Link>
  );
}
