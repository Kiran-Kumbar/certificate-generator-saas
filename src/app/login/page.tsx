import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { ArrowLeft, BadgeCheck, ClipboardList, FileText, ShieldCheck } from "lucide-react";
import { ThemeToggle } from "@/components/theme";
import { BrandMark } from "@/components/marketing/brand-mark";
import { LoginForm, LoginFormFallback } from "@/components/marketing/login-form";
import { MarketingStyles } from "@/components/marketing/marketing-styles";
import { MiniQr } from "@/components/marketing/product-visual";

export const metadata: Metadata = {
  title: "Sign in · Onqeva",
  description: "Sign in to your Onqeva workspace.",
};

const POINTS = [
  { icon: ClipboardList, text: "Public application forms for every program" },
  { icon: FileText, text: "Offer letters generated from your templates" },
  { icon: BadgeCheck, text: "Certificates anyone can verify with a scan" },
];

export default function LoginPage() {
  return (
    <div className="relative isolate flex min-h-screen flex-col overflow-x-clip lg:flex-row">
      <MarketingStyles />

      {/* ─── Brand panel (desktop) ─── */}
      <aside
        aria-label="About Onqeva"
        className="relative hidden overflow-hidden bg-[radial-gradient(120%_80%_at_100%_0%,rgb(10_92_230/0.38)_0%,transparent_55%),linear-gradient(160deg,#121214_0%,#0B0B0C_100%)] border-r border-[#fff]/[0.06] text-[#fff] lg:flex lg:w-[46%] lg:flex-col lg:justify-between lg:p-12 xl:p-16"
      >
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 opacity-60 [background-image:linear-gradient(to_right,rgb(255_255_255/0.05)_1px,transparent_1px),linear-gradient(to_bottom,rgb(255_255_255/0.05)_1px,transparent_1px)] [background-size:44px_44px] mask-radial" />
        <div aria-hidden="true" className="pointer-events-none absolute -right-32 -top-32 h-[28rem] w-[28rem] rounded-full bg-[#0A5CE6]/25 blur-3xl animate-aurora" />
        <div aria-hidden="true" className="pointer-events-none absolute -bottom-40 -left-24 h-96 w-96 rounded-full bg-[#0A5CE6]/10 blur-3xl animate-aurora [animation-delay:-9s]" />

        <div className="relative">
          <BrandMark tone="light" priority />
        </div>

        <div className="relative max-w-md">
          <p className="text-balance text-4xl font-semibold leading-[1.08] tracking-[-0.02em] xl:text-5xl">
            From application to certificate.{" "}
            <span className="bg-[linear-gradient(100deg,#9BE3FF,#00A8FF,#DCEBFF)] bg-[length:200%_auto] bg-clip-text text-transparent animate-gradient-x">
              In one place.
            </span>
          </p>
          <ul className="mt-10 space-y-5">
            {POINTS.map((p, i) => (
              <li
                key={p.text}
                className="flex animate-fade-up items-center gap-4 text-base text-[#E3EEFF]"
                style={{ animationDelay: `${200 + i * 120}ms` }}
              >
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#fff]/10 ring-1 ring-[#fff]/20 backdrop-blur">
                  <p.icon aria-hidden="true" className="h-5 w-5" />
                </span>
                {p.text}
              </li>
            ))}
          </ul>

          {/* floating verified chip */}
          <div className="mt-12 inline-flex animate-float items-center gap-3 rounded-2xl bg-[#fff]/10 p-3 pr-5 ring-1 ring-[#fff]/20 backdrop-blur-md">
            <span className="light-island rounded-xl bg-white p-1.5">
              <MiniQr className="h-11 w-11" scan />
            </span>
            <span>
              <span className="flex items-center gap-1.5 text-sm font-semibold">
                <ShieldCheck aria-hidden="true" className="h-4 w-4 text-emerald-300" />
                Verified certificate
              </span>
              <span className="mt-0.5 block font-mono text-xs text-[#BFD6FF]">SMC-2026-0417</span>
            </span>
          </div>
        </div>

        <p className="relative text-sm text-[#BFD6FF]/80">© Onqeva</p>
      </aside>

      {/* ─── Form ─── */}
      <main className="relative flex flex-1 flex-col px-4 py-6 sm:px-6 lg:px-12">
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 overflow-hidden">
          <div className="absolute inset-0 bg-grid opacity-50 mask-radial" />
          <div className="absolute left-1/2 top-1/3 h-[420px] w-[420px] -translate-x-1/2 rounded-full bg-[radial-gradient(closest-side,rgb(10_92_230/0.18),transparent)] blur-2xl animate-aurora dark:bg-[radial-gradient(closest-side,rgb(47_125_255/0.3),transparent)]" />
        </div>

        <div className="flex items-center justify-between gap-2">
          <div className="lg:hidden">
            <BrandMark priority />
          </div>
          <div className="ml-auto flex items-center gap-1.5">
            <Link
              href="/"
              className="inline-flex min-h-11 items-center gap-1.5 rounded-lg px-2 text-sm text-slate-600 transition-colors hover:text-slate-900"
            >
              <ArrowLeft aria-hidden="true" className="h-4 w-4" />
              Back to home
            </Link>
            <ThemeToggle />
          </div>
        </div>

        <div className="flex flex-1 items-center justify-center py-12">
          <div className="glass glow-border w-full max-w-md animate-pop rounded-[28px] border border-slate-200/70 p-6 shadow-[0_24px_64px_-32px_rgb(15_23_42/0.3)] sm:p-9 dark:shadow-[0_30px_80px_-30px_rgb(0_0_0/0.9)]">
            <h1 className="text-3xl font-semibold tracking-[-0.02em] text-slate-900 sm:text-[34px]">Sign in</h1>
            <p className="mt-2 text-base text-slate-600">Welcome back. Sign in to your institute’s workspace.</p>

            <div className="mt-8">
              <Suspense fallback={<LoginFormFallback />}>
                <LoginForm />
              </Suspense>
            </div>

            <p className="mt-8 text-sm leading-relaxed text-slate-500">
              Accounts are created by your institute’s administrator. Need to check a document instead?{" "}
              <Link href="/#verify" className="font-medium text-sky-700 hover:text-sky-800">
                Verify it here
              </Link>
              .
            </p>
          </div>
        </div>
      </main>
    </div>
  );
}
