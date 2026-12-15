import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowRight,
  BadgeCheck,
  Building2,
  ClipboardList,
  FileSpreadsheet,
  FileText,
  Fingerprint,
  GraduationCap,
  LayoutTemplate,
  Lock,
  Mail,
  Palette,
  QrCode,
  ShieldCheck,
  Sparkles,
  Users,
  type LucideIcon,
} from "lucide-react";
import { RevealObserver } from "@/components/theme";
import { SiteNav } from "@/components/marketing/site-nav";
import { ProductVisual } from "@/components/marketing/product-visual";
import { VerifyBox } from "@/components/marketing/verify-box";
import { BrandMark } from "@/components/marketing/brand-mark";
import { MarketingStyles } from "@/components/marketing/marketing-styles";
import { Marquee, type MarqueeItem } from "@/components/marketing/marquee";
import { Spotlight } from "@/components/marketing/spotlight";
import { Eyebrow, GlowDivider, Shine, gradientText, primaryButton, secondaryButton } from "@/components/marketing/ui";

export const metadata: Metadata = {
  title: "Onqeva — Student programs, offer letters and verifiable certificates",
  description:
    "Onqeva helps colleges and training institutes run student programs end to end: public application forms, automatic offer letters, and certificates anyone can verify by QR code.",
};

const STEPS: { icon: LucideIcon; title: string; body: string }[] = [
  {
    icon: ClipboardList,
    title: "Student applies",
    body: "Each program gets its own public application form. Share the link and applications arrive in your workspace.",
  },
  {
    icon: FileText,
    title: "Offer letter generated",
    body: "Turn on automatic offers and each applicant receives an offer letter built from your template.",
  },
  {
    icon: GraduationCap,
    title: "Program runs",
    body: "Track every participant in one place, with your team working side by side under the right roles.",
  },
  {
    icon: BadgeCheck,
    title: "Certificate issued",
    body: "On completion, issue a certificate with a QR code that anyone can scan to confirm it’s genuine.",
  },
];

const FEATURES: { icon: LucideIcon; title: string; body: string; wide?: boolean; tone: string }[] = [
  {
    icon: ClipboardList,
    title: "Program forms",
    body: "A public application page for every program, with your own fields, ready to share in a single link.",
    wide: true,
    tone: "from-[#0A5CE6] to-[#00A8FF]",
  },
  {
    icon: FileText,
    title: "Automatic offer letters",
    body: "Generated from your template as soon as a student applies, or issued when you choose.",
    tone: "from-[#1F70F5] to-[#0A5CE6]",
  },
  {
    icon: LayoutTemplate,
    title: "Template editor",
    body: "Drag names, dates, signatures, seals and QR codes onto your own design.",
    tone: "from-[#0A5CE6] to-[#00A8FF]",
  },
  {
    icon: FileSpreadsheet,
    title: "Excel bulk issue",
    body: "Upload a spreadsheet, map its columns, preview, then issue a whole batch at once.",
    tone: "from-[#1F70F5] to-[#0A5CE6]",
  },
  {
    icon: QrCode,
    title: "QR verification",
    body: "Every document carries a unique code and QR linking to its public record.",
    wide: true,
    tone: "from-[#0A5CE6] to-[#00A8FF]",
  },
  {
    icon: Users,
    title: "Team roles",
    body: "Invite colleagues as admins or staff, so everyone has the access their work needs.",
    tone: "from-[#1F70F5] to-[#0A5CE6]",
  },
  {
    icon: Mail,
    title: "Email delivery",
    body: "Send documents straight to students’ inboxes, branded with your institute’s details.",
    wide: true,
    tone: "from-[#0A5CE6] to-[#00A8FF]",
  },
  {
    icon: Palette,
    title: "Your own branding",
    body: "Each institute gets its own workspace, logo, colours and public pages.",
    wide: true,
    tone: "from-[#1F70F5] to-[#0A5CE6]",
  },
];

const MARQUEE: MarqueeItem[] = [
  { icon: <ClipboardList />, label: "Application forms" },
  { icon: <FileText />, label: "Offer letters" },
  { icon: <BadgeCheck />, label: "Certificates" },
  { icon: <QrCode />, label: "QR verification" },
  { icon: <FileSpreadsheet />, label: "Excel bulk issue" },
  { icon: <Palette />, label: "Institute branding" },
  { icon: <Users />, label: "Team roles" },
  { icon: <Mail />, label: "Email delivery" },
  { icon: <ShieldCheck />, label: "Revocation" },
  { icon: <Building2 />, label: "Multi-institute" },
];

const TRUST: { icon: LucideIcon; title: string; body: string }[] = [
  {
    icon: Building2,
    title: "Isolated by institute",
    body: "Every institute works in its own tenant. Programs, templates, students and documents are scoped to it and never shared with another workspace.",
  },
  {
    icon: Lock,
    title: "Student data stays private",
    body: "Applications and student records are visible only to signed-in members of your team. Public verification shows just what is needed to confirm a document.",
  },
  {
    icon: Fingerprint,
    title: "Tamper-evident verification",
    body: "Scanning a document shows the details held by the issuing institute, so an altered copy stands out. Revoked documents show as revoked.",
  },
];

function SectionHeader({
  eyebrow,
  icon,
  title,
  body,
  id,
}: {
  eyebrow: string;
  icon?: LucideIcon;
  title: React.ReactNode;
  body?: string;
  id: string;
}) {
  return (
    <div data-reveal className="mx-auto max-w-2xl text-center">
      <Eyebrow icon={icon}>{eyebrow}</Eyebrow>
      <h2
        id={id}
        className="mt-5 text-balance text-3xl font-semibold tracking-[-0.02em] text-slate-900 sm:text-[44px] sm:leading-[1.08]"
      >
        {title}
      </h2>
      {body && <p className="mt-4 text-pretty text-lg leading-relaxed text-slate-600">{body}</p>}
    </div>
  );
}

export default function HomePage() {
  const year = new Date().getFullYear();

  return (
    <div className="relative isolate flex min-h-screen flex-col overflow-x-clip text-slate-900">
      <MarketingStyles />
      <RevealObserver />

      {/* Ambient background */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[1100px] overflow-hidden">
        <div className="absolute inset-0 bg-grid opacity-60 mask-fade-b" />
        <div className="absolute left-1/2 top-[-260px] h-[640px] w-[1100px] max-w-[180vw] -translate-x-1/2 rounded-full bg-[radial-gradient(closest-side,rgb(10_92_230/0.28),transparent)] blur-2xl animate-aurora dark:bg-[radial-gradient(closest-side,rgb(10_92_230/0.2),transparent)]" />
        <div className="absolute right-[-160px] top-[180px] h-[420px] w-[420px] rounded-full bg-[radial-gradient(closest-side,rgb(0_168_255/0.22),transparent)] blur-2xl animate-aurora [animation-delay:-6s] dark:bg-[radial-gradient(closest-side,rgb(10_92_230/0.12),transparent)]" />
        <div className="absolute left-[-180px] top-[420px] h-[420px] w-[420px] rounded-full bg-[radial-gradient(closest-side,rgb(10_92_230/0.1),transparent)] blur-2xl animate-aurora [animation-delay:-12s] dark:bg-[radial-gradient(closest-side,rgb(10_92_230/0.07),transparent)]" />
      </div>

      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[60] focus:rounded-lg focus:bg-white focus:px-4 focus:py-3 focus:text-sm focus:font-medium focus:shadow-lg"
      >
        Skip to content
      </a>

      <SiteNav />

      <main id="main" className="flex-1">
        {/* ─── Hero ─── */}
        <section aria-labelledby="hero-title" className="relative">
          <div className="relative mx-auto max-w-6xl px-4 pb-14 pt-16 sm:px-6 sm:pt-24 lg:pb-20">
            <div className="mx-auto max-w-3xl text-center">
              <div className="animate-fade-up">
                <Eyebrow icon={Sparkles}>For colleges and training institutes</Eyebrow>
              </div>
              <h1
                id="hero-title"
                className="mt-6 animate-fade-up text-balance text-[42px] font-semibold leading-[1.02] tracking-[-0.035em] text-slate-900 [animation-delay:80ms] sm:text-6xl lg:text-[76px]"
              >
                From application to certificate.{" "}
                <span className={gradientText}>In one place.</span>
              </h1>
              <p className="mx-auto mt-6 max-w-2xl animate-fade-up text-pretty text-lg leading-relaxed text-slate-600 [animation-delay:160ms] sm:text-xl">
                Onqeva runs your student programs end to end — a public application form, an automatic
                offer letter, and a certificate anyone can verify with a scan.
              </p>
              <div className="mt-10 flex animate-fade-up flex-col items-center justify-center gap-3 [animation-delay:240ms] sm:flex-row">
                <Link href="/login" className={`${primaryButton} min-h-12 w-full rounded-full px-7 text-base sm:w-auto`}>
                  <Shine />
                  Sign in to your workspace
                  <ArrowRight
                    aria-hidden="true"
                    className="h-4 w-4 transition-transform duration-300 group-hover/btn:translate-x-0.5"
                  />
                </Link>
                <a href="#verify" className={`${secondaryButton} min-h-12 w-full px-7 text-base sm:w-auto`}>
                  <QrCode aria-hidden="true" className="h-4 w-4 text-sky-600" />
                  Verify a document
                </a>
              </div>
              <ul className="mt-8 flex animate-fade-up flex-wrap items-center justify-center gap-x-6 gap-y-2 text-sm text-slate-500 [animation-delay:320ms]">
                {["Own branding per institute", "QR on every document", "No student login needed"].map((t) => (
                  <li key={t} className="inline-flex items-center gap-1.5">
                    <BadgeCheck aria-hidden="true" className="h-4 w-4 text-emerald-500" />
                    {t}
                  </li>
                ))}
              </ul>
            </div>

            <div className="relative mx-auto mt-16 max-w-5xl sm:mt-20">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-10 -top-10 bottom-10 -z-10 rounded-[40px] bg-gradient-to-b from-sky-500/25 via-[#00A8FF]/10 to-transparent blur-3xl dark:from-sky-500/[0.18] dark:via-transparent"
              />
              <div className="oq-tilt-in">
                <ProductVisual />
              </div>
            </div>
          </div>

          <div className="mx-auto max-w-5xl px-4 pb-6 sm:px-6">
            <Marquee items={MARQUEE} label="What Onqeva handles" />
          </div>
        </section>

        {/* ─── How it works ─── */}
        <section id="how-it-works" aria-labelledby="how-title" className="relative scroll-mt-24 py-20 sm:py-28">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <SectionHeader
              id="how-title"
              eyebrow="How it works"
              icon={Sparkles}
              title={
                <>
                  One flow, from first application <span className={gradientText}>to final certificate.</span>
                </>
              }
              body="Set up a program once. Onqeva carries each student through it."
            />

            <div data-reveal className="relative mt-16">
              {/* connecting line (desktop) */}
              <div aria-hidden="true" className="absolute left-[12.5%] right-[12.5%] top-[27px] hidden h-px bg-slate-200 lg:block">
                <div className="oq-draw-x h-full w-full bg-gradient-to-r from-[#0A5CE6] via-[#2F7DFF] to-[#00A8FF]" />
              </div>
              <ol className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {STEPS.map((s, i) => (
                  <li key={s.title} className="relative flex flex-col items-center text-center lg:px-2">
                    <span
                      className="oq-light relative z-10 flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-sky-500 to-[#00A8FF] text-[#fff] shadow-[0_10px_30px_-8px_rgb(10_92_230/0.7)] ring-4 ring-[var(--background)]"
                      style={{ "--oq-d": `${300 + i * 220}ms` } as React.CSSProperties}
                    >
                      <s.icon aria-hidden="true" className="h-6 w-6" />
                    </span>
                    <span className="mt-5 text-xs font-semibold uppercase tracking-[0.14em] text-sky-600">Step {i + 1}</span>
                    <h3 className="mt-2 text-lg font-semibold tracking-tight">{s.title}</h3>
                    <p className="mt-2 max-w-[260px] text-[15px] leading-relaxed text-slate-600">{s.body}</p>
                  </li>
                ))}
              </ol>
            </div>
          </div>
        </section>

        <GlowDivider />

        {/* ─── Features (bento) ─── */}
        <section id="features" aria-labelledby="features-title" className="scroll-mt-24 py-20 sm:py-28">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <SectionHeader
              id="features-title"
              eyebrow="Features"
              icon={LayoutTemplate}
              title="Everything an institute needs to issue documents it can stand behind."
            />
            <Spotlight className="mt-14">
              <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {FEATURES.map((f, i) => (
                  <li
                    key={f.title}
                    data-reveal
                    style={{ "--reveal-delay": `${(i % 4) * 80}ms` } as React.CSSProperties}
                    className={`oq-spot group rounded-3xl border border-slate-200/80 bg-white/70 p-6 backdrop-blur transition-transform duration-500 ease-apple hover:-translate-y-1 dark:bg-white/60 ${
                      f.wide ? "lg:col-span-2" : ""
                    }`}
                  >
                    <span
                      className={`flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br ${f.tone} text-[#fff] shadow-[0_8px_20px_-8px_rgb(10_40_110/0.55)] transition-transform duration-500 ease-apple group-hover:-rotate-6 group-hover:scale-110`}
                    >
                      <f.icon aria-hidden="true" className="h-5 w-5" />
                    </span>
                    <h3 className="mt-5 text-base font-semibold tracking-tight">{f.title}</h3>
                    <p className="mt-1.5 text-[15px] leading-relaxed text-slate-600">{f.body}</p>
                  </li>
                ))}
              </ul>
            </Spotlight>
          </div>
        </section>

        {/* ─── Verify ─── */}
        <section id="verify" aria-labelledby="verify-title" className="scroll-mt-24 px-4 pb-20 sm:px-6 sm:pb-28">
          <div
            data-reveal
            className="glow-border relative mx-auto max-w-4xl overflow-hidden rounded-[32px] border border-slate-200/80 bg-gradient-to-b from-sky-50/90 to-white px-6 py-12 shadow-[0_24px_64px_-32px_rgb(15_23_42/0.25)] sm:px-12 sm:py-16 dark:from-[#161618] dark:to-[#0E0E10] dark:border-[#fff]/[0.08] dark:shadow-[0_30px_80px_-30px_rgb(0_0_0/0.9)]"
          >
            <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-grid opacity-60 mask-radial" />
            <div className="relative mx-auto max-w-2xl text-center">
              <span className="relative mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-sky-500 to-[#00A8FF] text-[#fff] shadow-[0_12px_30px_-8px_rgb(10_92_230/0.7)] animate-float">
                <QrCode aria-hidden="true" className="h-7 w-7" />
              </span>
              <h2
                id="verify-title"
                className="mt-6 text-balance text-3xl font-semibold tracking-[-0.02em] sm:text-[44px] sm:leading-[1.08]"
              >
                Verify a document
              </h2>
              <p className="mt-4 text-pretty text-lg leading-relaxed text-slate-600">
                Received an offer letter or certificate issued with Onqeva? Check it against the issuing
                institute’s record. No account needed.
              </p>
            </div>
            <div className="relative mx-auto mt-10 max-w-2xl">
              <VerifyBox />
            </div>
          </div>
        </section>

        {/* ─── Trust & security ─── */}
        <section id="security" aria-labelledby="trust-title" className="scroll-mt-24 py-20 sm:py-28">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <SectionHeader
              id="trust-title"
              eyebrow="Security"
              icon={ShieldCheck}
              title="Built to be trusted by students, institutes and employers."
            />
            <Spotlight className="mt-14">
              <ul className="grid gap-4 md:grid-cols-3">
                {TRUST.map((t, i) => (
                  <li
                    key={t.title}
                    data-reveal
                    style={{ "--reveal-delay": `${i * 100}ms` } as React.CSSProperties}
                    className="oq-spot rounded-3xl border border-slate-200/80 bg-white/70 p-7 backdrop-blur dark:bg-white/60"
                  >
                    <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-sky-50 text-sky-600 ring-1 ring-sky-200/70">
                      <t.icon aria-hidden="true" className="h-5 w-5" />
                    </span>
                    <h3 className="mt-6 text-lg font-semibold tracking-tight">{t.title}</h3>
                    <p className="mt-2 text-[15px] leading-relaxed text-slate-600">{t.body}</p>
                  </li>
                ))}
              </ul>
            </Spotlight>
          </div>
        </section>

        {/* ─── Final CTA ─── */}
        <section aria-labelledby="cta-title" className="px-4 pb-20 sm:px-6 sm:pb-28">
          <div
            data-reveal
            className="relative mx-auto max-w-6xl overflow-hidden rounded-[32px] border border-[#fff]/[0.08] bg-[radial-gradient(90%_120%_at_100%_0%,rgb(10_92_230/0.35)_0%,transparent_55%),linear-gradient(180deg,#151517_0%,#0C0C0D_100%)] px-6 py-16 text-center text-[#fff] shadow-[inset_0_1px_0_rgb(255_255_255/0.06),0_30px_80px_-30px_rgb(0_0_0/0.8)] sm:px-12 sm:py-20"
          >
            <div aria-hidden="true" className="pointer-events-none absolute inset-0 opacity-60 [background-image:linear-gradient(to_right,rgb(255_255_255/0.05)_1px,transparent_1px),linear-gradient(to_bottom,rgb(255_255_255/0.05)_1px,transparent_1px)] [background-size:44px_44px] mask-radial" />
            <div aria-hidden="true" className="pointer-events-none absolute -right-24 -top-24 h-80 w-80 rounded-full bg-[#0A5CE6]/25 blur-3xl animate-aurora" />
            <div aria-hidden="true" className="pointer-events-none absolute -bottom-32 -left-20 h-80 w-80 rounded-full bg-[#0A5CE6]/10 blur-3xl animate-aurora [animation-delay:-8s]" />
            <div className="relative mx-auto max-w-2xl">
              <h2 id="cta-title" className="text-balance text-3xl font-semibold tracking-[-0.02em] sm:text-5xl sm:leading-[1.05]">
                Ready when your next program is.
              </h2>
              <p className="mt-4 text-pretty text-lg leading-relaxed text-[#B4B4BD]">
                Sign in to set up a program, design your templates and start accepting applications.
              </p>
              <Link
                href="/login"
                className="group/btn relative mt-10 inline-flex min-h-12 items-center justify-center gap-2 overflow-hidden rounded-full bg-[#fff] px-7 text-base font-semibold text-[#0A0A0B] shadow-[0_10px_30px_-10px_rgb(0_0_0/0.5)] transition-transform duration-300 ease-apple hover:-translate-y-0.5"
              >
                Sign in to your workspace
                <ArrowRight aria-hidden="true" className="h-4 w-4 transition-transform group-hover/btn:translate-x-0.5" />
              </Link>
            </div>
          </div>
        </section>
      </main>

      <footer className="glass border-t border-slate-200/70">
        <div className="mx-auto flex max-w-6xl flex-col gap-6 px-4 py-10 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div className="flex flex-col gap-2">
            <BrandMark />
            <p className="text-sm text-slate-500">
              © {year} Onqeva. Student programs, offer letters and verifiable certificates.
            </p>
          </div>
          <nav aria-label="Footer">
            <ul className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-slate-600">
              {[
                ["#features", "Features"],
                ["#how-it-works", "How it works"],
                ["#verify", "Verify a document"],
              ].map(([href, label]) => (
                <li key={href}>
                  <a href={href} className="inline-flex min-h-11 items-center px-2 hover:text-slate-900">
                    {label}
                  </a>
                </li>
              ))}
              <li>
                <Link href="/login" className="inline-flex min-h-11 items-center px-2 hover:text-slate-900">
                  Sign in
                </Link>
              </li>
              <li>
                <a href="https://onqeva.in/" className="inline-flex min-h-11 items-center px-2 hover:text-slate-900">
                  Onqeva software studio
                </a>
              </li>
            </ul>
          </nav>
        </div>
      </footer>
    </div>
  );
}
