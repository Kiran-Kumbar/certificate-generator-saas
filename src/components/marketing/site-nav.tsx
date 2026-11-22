import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { ThemeToggle } from "@/components/theme";
import { BrandMark } from "./brand-mark";
import { primaryButton, Shine } from "./ui";

const LINKS = [
  { href: "#how-it-works", label: "How it works" },
  { href: "#features", label: "Features" },
  { href: "#security", label: "Security" },
  { href: "#verify", label: "Verify" },
];

/** Floating glass navigation bar. */
export function SiteNav() {
  return (
    <header className="sticky top-0 z-50 px-3 pt-3 sm:px-4">
      <nav
        aria-label="Main"
        className="glass glow-border mx-auto flex h-14 max-w-6xl items-center justify-between gap-2 rounded-2xl border border-slate-900/[0.06] pl-2 pr-2 shadow-[0_10px_40px_-16px_rgb(10_50_130/0.25)] sm:pl-3 dark:shadow-[0_10px_40px_-12px_rgb(0_0_0/0.7)]"
      >
        <BrandMark priority className="px-1" />

        <ul className="hidden items-center gap-0.5 md:flex">
          {LINKS.map((l) => (
            <li key={l.href}>
              <a
                href={l.href}
                className="group relative inline-flex min-h-11 items-center rounded-lg px-3 text-sm text-slate-600 transition-colors hover:text-slate-900"
              >
                {l.label}
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-3 bottom-1.5 h-px origin-left scale-x-0 bg-gradient-to-r from-[#0A5CE6] to-[#00A8FF] transition-transform duration-300 ease-apple group-hover:scale-x-100"
                />
              </a>
            </li>
          ))}
        </ul>

        <div className="flex items-center gap-1.5">
          <a
            href="#verify"
            className="inline-flex min-h-11 items-center rounded-lg px-2.5 text-sm text-slate-600 transition-colors hover:text-slate-900 md:hidden"
          >
            Verify
          </a>
          <ThemeToggle />
          <Link href="/login" className={`${primaryButton} min-h-11 rounded-full px-4 text-sm sm:px-5`}>
            <Shine />
            Sign in
            <ArrowRight
              aria-hidden="true"
              className="hidden h-3.5 w-3.5 transition-transform duration-300 group-hover/btn:translate-x-0.5 sm:block"
            />
          </Link>
        </div>
      </nav>
    </header>
  );
}
