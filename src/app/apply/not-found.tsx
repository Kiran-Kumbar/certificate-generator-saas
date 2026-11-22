import Link from "next/link";

export default function ApplyNotFound() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-[var(--background)] px-5">
      <div className="max-w-sm text-center">
        <div className="text-[13px] font-semibold uppercase tracking-[0.08em] text-slate-400">404</div>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight text-slate-900">This page isn&apos;t available</h1>
        <p className="mt-2 text-[15px] text-slate-500 leading-relaxed">
          The link may be mistyped, or the program is no longer taking applications. Check the link you were given by your
          institute.
        </p>
        <Link href="/" className="mt-6 inline-flex h-10 items-center rounded-[10px] px-4 text-sm font-medium text-sky-700 hover:bg-sky-50">
          Go to Onqeva
        </Link>
      </div>
    </div>
  );
}
