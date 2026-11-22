import Link from "next/link";
import { Lock } from "lucide-react";
import { TenantLogo } from "@/components/ui/kit";
import { ThemeToggle } from "@/components/theme";

export interface PublicBrand {
  name: string;
  slug: string;
  logoUrl: string;
  primaryColor: string;
  accentColor: string;
  tagline: string;
  website: string;
  email: string;
}

/** Branded frame for the public student pages. Shows the institute, never internal data. */
export function PublicShell({ brand, children, wide }: { brand: PublicBrand; children: React.ReactNode; wide?: boolean }) {
  return (
    <div className="relative isolate min-h-screen flex flex-col overflow-x-clip">
      <div aria-hidden className="pointer-events-none absolute inset-0 -z-10 overflow-hidden">
        <div className="absolute inset-0 bg-[var(--background)]" />
        <div
          className="absolute left-1/2 top-[-180px] h-[520px] w-[900px] max-w-[160vw] -translate-x-1/2 rounded-full opacity-[0.16] blur-[110px] animate-aurora dark:opacity-[0.28]"
          style={{ background: `radial-gradient(closest-side, ${brand.primaryColor}, transparent)` }}
        />
        <div
          className="absolute right-[-10%] top-[120px] h-[360px] w-[360px] rounded-full opacity-[0.10] blur-[100px] animate-aurora [animation-delay:-8s] dark:opacity-[0.2]"
          style={{ background: `radial-gradient(closest-side, ${brand.accentColor || brand.primaryColor}, transparent)` }}
        />
        <div className="absolute inset-x-0 top-0 h-[520px] bg-grid opacity-50 mask-fade-b" />
      </div>
      <header className="relative">
        <div className="mx-auto flex max-w-3xl items-center gap-3 px-5 pt-8 pb-6">
          <Link href={`/apply/${brand.slug}`} className="flex min-w-0 items-center gap-3">
            <TenantLogo name={brand.name} logoUrl={brand.logoUrl} color={brand.primaryColor} size={44} />
            <div className="min-w-0">
              <div className="truncate text-[15px] font-semibold tracking-tight text-slate-900">{brand.name}</div>
              {brand.tagline && <div className="truncate text-[12px] text-slate-500">{brand.tagline}</div>}
            </div>
          </Link>
          <ThemeToggle className="ml-auto shrink-0" />
        </div>
      </header>

      <main className={`relative mx-auto w-full flex-1 px-5 pb-16 ${wide ? "max-w-3xl" : "max-w-2xl"}`}>{children}</main>

      <footer className="glass relative border-t border-slate-200/70">
        <div className="mx-auto flex max-w-3xl flex-col items-center justify-between gap-2 px-5 py-5 text-[12px] text-slate-500 sm:flex-row">
          <span className="inline-flex items-center gap-1.5">
            <Lock size={12} />
            Your details are shared only with {brand.name}.
          </span>
          <span>
            Powered by{" "}
            <Link href="/" className="font-semibold text-slate-600 hover:text-slate-900">
              Onqeva
            </Link>
          </span>
        </div>
      </footer>
    </div>
  );
}
