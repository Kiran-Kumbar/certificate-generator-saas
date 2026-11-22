"use client";

import { useId, useState } from "react";
import { useSearchParams } from "next/navigation";
import { ArrowRight, CircleAlert, Eye, EyeOff, LoaderCircle } from "lucide-react";
import { primaryButton, Shine } from "./ui";

/** Only same-origin relative paths are honoured, never protocol-relative ones. */
function safeFrom(from: string | null): string | null {
  if (!from) return null;
  if (!from.startsWith("/") || from.startsWith("//") || from.startsWith("/\\")) return null;
  return from;
}

const inputClass =
  "h-12 w-full rounded-xl border border-slate-300/80 bg-white/90 px-4 text-base text-slate-900 shadow-[0_1px_2px_rgb(15_23_42/0.05)] outline-none transition placeholder:text-slate-500 hover:border-slate-400/70 focus:border-sky-500 focus:ring-4 focus:ring-sky-500/20 disabled:bg-slate-50 aria-[invalid=true]:border-red-400 dark:border-[#fff]/[0.12] dark:bg-[#0E0E10]/80 dark:hover:border-[#fff]/20 dark:focus:border-sky-500";

export function LoginForm() {
  const searchParams = useSearchParams();
  const emailId = useId();
  const passwordId = useId();
  const errorId = useId();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleLogin(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (loading) return;
    setLoading(true);
    setError("");

    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });

      const data: { error?: string; redirectTo?: string } = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || "Login failed");
      }

      const target = safeFrom(searchParams.get("from")) ?? safeFrom(data.redirectTo ?? null) ?? "/dashboard";
      window.location.href = target;
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Invalid credentials");
      setLoading(false);
    }
  }

  const describedBy = error ? errorId : undefined;

  return (
    <form onSubmit={handleLogin} className="space-y-5">
      <div aria-live="polite" id={errorId}>
        {error && (
          <div
            role="alert"
            className="flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
          >
            <CircleAlert aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}
      </div>

      <div>
        <label htmlFor={emailId} className="mb-2 block text-sm font-medium text-slate-700">
          Email
        </label>
        <input
          id={emailId}
          name="email"
          type="email"
          autoComplete="email"
          inputMode="email"
          autoCapitalize="off"
          spellCheck={false}
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          disabled={loading}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          placeholder="name@institute.edu"
          className={inputClass}
        />
      </div>

      <div>
        <label htmlFor={passwordId} className="mb-2 block text-sm font-medium text-slate-700">
          Password
        </label>
        <div className="relative">
          <input
            id={passwordId}
            name="password"
            type={showPassword ? "text" : "password"}
            autoComplete="current-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            disabled={loading}
            aria-invalid={error ? true : undefined}
            aria-describedby={describedBy}
            placeholder="Your password"
            className={`${inputClass} pr-14`}
          />
          <button
            type="button"
            onClick={() => setShowPassword((v) => !v)}
            aria-label={showPassword ? "Hide password" : "Show password"}
            aria-pressed={showPassword}
            aria-controls={passwordId}
            className="absolute right-1 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-lg text-slate-500 transition-colors hover:text-slate-900"
          >
            {showPassword ? (
              <EyeOff aria-hidden="true" className="h-5 w-5" />
            ) : (
              <Eye aria-hidden="true" className="h-5 w-5" />
            )}
          </button>
        </div>
      </div>

      <button
        type="submit"
        disabled={loading}
        aria-busy={loading}
        className={`${primaryButton} h-12 w-full rounded-xl text-base`}
      >
        <Shine />
        {loading && <LoaderCircle aria-hidden="true" className="h-5 w-5 animate-spin" />}
        {loading ? "Signing in…" : "Sign in"}
        {!loading && (
          <ArrowRight
            aria-hidden="true"
            className="h-4 w-4 transition-transform duration-300 group-hover/btn:translate-x-0.5"
          />
        )}
      </button>
    </form>
  );
}

/** Same footprint as the form, shown while search params resolve. */
export function LoginFormFallback() {
  return (
    <div aria-hidden="true" className="space-y-5">
      <div className="h-[76px] animate-pulse rounded-xl bg-slate-100/70" />
      <div className="h-[76px] animate-pulse rounded-xl bg-slate-100/70" />
      <div className="h-12 rounded-xl bg-[#0A5CE6]/40" />
    </div>
  );
}
