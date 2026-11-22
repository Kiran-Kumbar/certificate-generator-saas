import { BadgeCheck, Check, Lock, Send, Sparkles, UserRound } from "lucide-react";

/**
 * Decorative, HTML/CSS-only mock of the Onqeva flow inside a floating app window:
 * application form → offer letter → certificate with QR.
 * The two paper documents sit in `.light-island` so they stay paper-white in dark mode.
 */

// Deterministic 11×11 "QR-like" pattern (finder squares in three corners).
const QR_SIZE = 11;
const QR_BITS =
  "00000000000" +
  "00000000000" +
  "00000000000" +
  "00010110100" +
  "00001101011" +
  "00110010110" +
  "01011011001" +
  "00100101101" +
  "00011010010" +
  "00010111011" +
  "00001100101";

function isFinder(r: number, c: number) {
  const inBox = (r0: number, c0: number) => r >= r0 && r < r0 + 3 && c >= c0 && c < c0 + 3;
  return inBox(0, 0) || inBox(0, QR_SIZE - 3) || inBox(QR_SIZE - 3, 0);
}

export function MiniQr({ className = "h-14 w-14", scan = false }: { className?: string; scan?: boolean }) {
  const cells: boolean[] = [];
  for (let r = 0; r < QR_SIZE; r++) {
    for (let c = 0; c < QR_SIZE; c++) {
      cells.push(isFinder(r, c) || QR_BITS[r * QR_SIZE + c] === "1");
    }
  }
  return (
    <div className={`relative overflow-hidden rounded-md bg-[#fff] p-1 ring-1 ring-slate-200 ${className}`}>
      <div
        className="grid h-full w-full gap-px"
        style={{ gridTemplateColumns: `repeat(${QR_SIZE}, minmax(0, 1fr))` }}
      >
        {cells.map((on, i) => (
          <span key={i} className={on ? "rounded-[1px] bg-[#0B1220]" : ""} />
        ))}
      </div>
      {scan && (
        <span className="oq-scan absolute inset-x-0 top-0 block h-3 bg-gradient-to-b from-transparent via-[#00A8FF]/70 to-transparent [--oq-scan:44px]" />
      )}
    </div>
  );
}

function Line({ w, tone = "slate" }: { w: string; tone?: "slate" | "brand" }) {
  return (
    <span
      className={`block h-1.5 rounded-full ${tone === "brand" ? "bg-sky-200" : "bg-slate-200"}`}
      style={{ width: w }}
    />
  );
}

function StageLabel({ n, children }: { n: number; children: React.ReactNode }) {
  return (
    <p className="mb-3 flex items-center gap-2 text-xs font-medium text-slate-600">
      <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[linear-gradient(135deg,#0A5CE6,#00A8FF)] text-[10px] font-semibold text-white shadow-[0_0_12px_rgb(0_168_255/0.5)]">
        {n}
      </span>
      {children}
    </p>
  );
}

/** Line with a light pulse travelling along it (vertical on mobile, horizontal from md). */
function Connector() {
  return (
    <div className="flex items-center justify-center md:pt-[4.5rem]">
      <span className="relative block h-8 w-px overflow-hidden bg-slate-900/10 md:hidden dark:bg-[#fff]/10">
        <span className="oq-flow-y absolute inset-0 bg-gradient-to-b from-transparent via-[#00A8FF] to-transparent" />
      </span>
      <span className="relative hidden h-px w-8 overflow-hidden bg-slate-900/10 md:block lg:w-12 dark:bg-[#fff]/10">
        <span className="oq-flow-x absolute inset-0 bg-gradient-to-r from-transparent via-[#00A8FF] to-transparent" />
      </span>
    </div>
  );
}

const uiCard =
  "rounded-2xl border border-slate-200/80 bg-white p-4 shadow-[0_1px_2px_rgb(15_23_42/0.04),0_16px_40px_-16px_rgb(10_40_110/0.25)] dark:border-[#fff]/[0.08] dark:bg-[#161618] dark:shadow-[0_16px_40px_-16px_rgb(0_0_0/0.8)]";

const paper =
  "light-island rounded-2xl border border-slate-200/80 bg-white p-4 shadow-[0_1px_2px_rgb(15_23_42/0.04),0_20px_50px_-18px_rgb(10_40_110/0.35)] dark:shadow-[0_24px_60px_-20px_rgb(0_0_0/0.9)]";

export function ProductVisual() {
  return (
    <figure className="relative">
      <figcaption className="sr-only">
        Illustration of the Onqeva flow: a student submits an application form, an offer letter is
        generated automatically, and a certificate with a verification QR code is issued at the end
        of the program.
      </figcaption>

      <div aria-hidden="true" className="relative">
        {/* Glow pooled under the window */}
        <div className="pointer-events-none absolute -inset-x-4 -bottom-16 top-16 animate-pulse-glow rounded-[64px] bg-[radial-gradient(55%_60%_at_50%_45%,rgb(10_92_230/0.28),transparent_75%)] dark:bg-[radial-gradient(55%_60%_at_50%_45%,rgb(10_92_230/0.3),transparent_75%)]" />

        {/* App window */}
        <div className="glow-border relative rounded-[26px] border border-slate-900/[0.06] bg-white/60 p-1.5 shadow-[0_50px_120px_-40px_rgb(10_60_160/0.45)] backdrop-blur-xl dark:border-[#fff]/[0.06] dark:bg-[#141416]/60 dark:shadow-[0_50px_140px_-40px_rgb(0_0_0/0.9)]">
          {/* Chrome */}
          <div className="flex items-center gap-3 px-3 py-2.5">
            <div className="flex gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-[#FF5F57]/90" />
              <span className="h-2.5 w-2.5 rounded-full bg-[#FEBC2E]/90" />
              <span className="h-2.5 w-2.5 rounded-full bg-[#28C840]/90" />
            </div>
            <div className="mx-auto flex min-w-0 items-center gap-1.5 truncate rounded-md bg-slate-900/[0.04] px-3 py-1 text-[11px] text-slate-500 dark:bg-[#fff]/[0.05]">
              <Lock className="h-3 w-3 shrink-0" />
              <span className="truncate">your-institute.onqeva.in/programs/web-dev</span>
            </div>
            <span className="hidden items-center gap-1.5 text-[11px] font-medium text-emerald-700 sm:inline-flex">
              <span className="relative flex h-2 w-2">
                <span className="oq-ping absolute inset-0 rounded-full bg-emerald-500" />
                <span className="relative h-2 w-2 rounded-full bg-emerald-500" />
              </span>
              Live
            </span>
          </div>

          {/* Canvas */}
          <div className="relative overflow-hidden rounded-[20px] border border-slate-900/[0.05] bg-[#F3F6FD] p-4 sm:p-6 dark:border-[#fff]/[0.05] dark:bg-[#0E0E10]">
            <div className="bg-grid pointer-events-none absolute inset-0 opacity-70 [mask-image:radial-gradient(ellipse_at_center,black_20%,transparent_75%)]" />

            <div className="relative grid grid-cols-1 items-start gap-3 md:grid-cols-[1fr_auto_1fr_auto_1fr] md:gap-2">
              {/* 1 — Application form (app UI) */}
              <div>
                <StageLabel n={1}>Application</StageLabel>
                <div className={uiCard}>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-[13px] font-semibold text-slate-900">Web Development Internship</p>
                      <p className="mt-0.5 text-[11px] text-slate-500">Apply · 8 weeks</p>
                    </div>
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-sky-50 text-sky-600 dark:text-[#5C9BFF]">
                      <UserRound className="h-3.5 w-3.5" />
                    </span>
                  </div>
                  <div className="mt-4 space-y-2.5">
                    {[
                      ["Full name", "Ananya Rao"],
                      ["Email", "ananya@college.edu"],
                      ["College", "City Engineering College"],
                    ].map(([f, v], i) => (
                      <div key={f}>
                        <p className="mb-1 text-[10px] font-medium text-slate-500">{f}</p>
                        <div className="flex h-7 items-center rounded-md border border-slate-200 bg-slate-50 px-2 text-[11px] text-slate-700">
                          <span className="truncate">{v}</span>
                          {i === 2 && <span className="oq-blink ml-px h-3.5 w-px bg-sky-600 dark:bg-[#5C9BFF]" />}
                        </div>
                      </div>
                    ))}
                  </div>
                  <div className="relative mt-4 flex h-8 items-center justify-center gap-1.5 overflow-hidden rounded-lg bg-[linear-gradient(180deg,#1F6EF5,#0A55D6)] text-[11px] font-medium text-white">
                    <span className="animate-shimmer absolute inset-0 bg-[linear-gradient(110deg,transparent_35%,rgb(255_255_255/0.28)_50%,transparent_65%)] bg-[length:200%_100%]" />
                    <Send className="relative h-3 w-3" />
                    <span className="relative">Submit application</span>
                  </div>
                </div>
              </div>

              <Connector />

              {/* 2 — Offer letter (paper) */}
              <div>
                <StageLabel n={2}>Offer letter</StageLabel>
                <div className={paper}>
                  <div className="flex items-center justify-between">
                    <span className="h-5 w-5 rounded-md bg-gradient-to-br from-sky-600 to-brand-accent" />
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-medium text-emerald-700">
                      <Check className="h-3 w-3" /> Sent automatically
                    </span>
                  </div>
                  <span className="mt-3 block h-px w-full bg-gradient-to-r from-sky-600/40 via-sky-200 to-transparent" />
                  <p className="mt-3 text-[13px] font-semibold text-slate-900">Offer Letter</p>
                  <p className="mt-1 text-[10px] text-slate-500">Dear Ananya,</p>
                  <div className="mt-2.5 space-y-2">
                    <Line w="92%" />
                    <Line w="86%" />
                    <Line w="95%" />
                    <Line w="70%" />
                  </div>
                  <div className="mt-3 space-y-2">
                    <Line w="88%" tone="brand" />
                    <Line w="60%" />
                  </div>
                  <div className="mt-5 flex items-end justify-between">
                    <div>
                      <svg viewBox="0 0 80 20" className="h-4 w-16 text-sky-700" fill="none">
                        <path
                          d="M2 14c6-9 10-10 12-5s-3 8 2 6 7-11 11-9-2 9 3 8 6-7 10-6 2 6 6 5 8-5 12-4 6 3 12 1"
                          stroke="currentColor"
                          strokeWidth="1.4"
                          strokeLinecap="round"
                        />
                      </svg>
                      <span className="block h-px w-16 bg-slate-300" />
                      <p className="mt-1 text-[9px] text-slate-500">Authorised signatory</p>
                    </div>
                    <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[9px] font-semibold text-slate-600">
                      PDF
                    </span>
                  </div>
                </div>
              </div>

              <Connector />

              {/* 3 — Certificate (paper) */}
              <div className="relative">
                <StageLabel n={3}>Certificate</StageLabel>
                <div className="relative animate-float">
                  <div className="pointer-events-none absolute -inset-3 rounded-[28px] bg-[radial-gradient(closest-side,rgb(0_168_255/0.35),transparent)] dark:bg-[radial-gradient(closest-side,rgb(0_168_255/0.45),transparent)]" />
                  <div className={`${paper} relative p-2`}>
                    <div className="rounded-xl border border-sky-200 bg-gradient-to-b from-sky-50/70 to-white p-4">
                      <div className="flex items-center justify-center gap-1.5 text-sky-700">
                        <Sparkles className="h-3 w-3" />
                        <p className="text-center text-[9px] font-semibold uppercase tracking-[0.2em]">
                          Certificate of Completion
                        </p>
                      </div>
                      <p className="mt-1 text-center text-[10px] text-slate-500">This certifies that</p>
                      <p className="mt-1.5 text-center font-serif text-lg italic leading-tight text-slate-900">
                        Ananya Rao
                      </p>
                      <div className="mx-auto mt-2 flex w-4/5 flex-col items-center gap-1.5">
                        <Line w="100%" />
                        <Line w="72%" />
                      </div>
                      <div className="mt-4 flex items-end justify-between gap-2">
                        <div>
                          <span className="inline-flex items-center gap-1 rounded-full bg-[#0A5CE6] px-2 py-0.5 text-[10px] font-medium text-white">
                            <BadgeCheck className="h-3 w-3" /> Verified
                          </span>
                          <p className="mt-1.5 font-mono text-[9px] text-slate-500">Scan to verify</p>
                        </div>
                        <MiniQr scan />
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Floating notifications (desktop only) */}
        <div className="absolute -left-10 top-28 hidden animate-float items-center gap-3 rounded-2xl border border-slate-900/[0.06] bg-white/80 p-3 pr-4 shadow-[0_20px_50px_-20px_rgb(10_40_110/0.4)] backdrop-blur-xl [animation-delay:-2s] lg:flex dark:border-[#fff]/[0.08] dark:bg-[#161618]/80">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[linear-gradient(135deg,#0A5CE6,#00A8FF)] text-white">
            <UserRound className="h-4 w-4" />
          </span>
          <div>
            <p className="text-xs font-semibold text-slate-900">New application</p>
            <p className="text-[11px] text-slate-500">Ananya Rao · just now</p>
          </div>
        </div>
        <div className="absolute -right-8 bottom-16 hidden animate-float items-center gap-3 rounded-2xl border border-slate-900/[0.06] bg-white/80 p-3 pr-4 shadow-[0_20px_50px_-20px_rgb(10_40_110/0.4)] backdrop-blur-xl [animation-delay:-4.5s] lg:flex dark:border-[#fff]/[0.08] dark:bg-[#161618]/80">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
            <BadgeCheck className="h-4 w-4" />
          </span>
          <div>
            <p className="text-xs font-semibold text-slate-900">Certificate verified</p>
            <p className="text-[11px] text-slate-500">Scanned by an employer</p>
          </div>
        </div>
      </div>
    </figure>
  );
}
