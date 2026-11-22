"use client";

import { useId, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, ScanLine } from "lucide-react";
import { primaryButton, Shine } from "./ui";

/**
 * Accepts either a bare verification code or a full verification URL
 * (e.g. https://smc.onqeva.in/verify/ABC123?x=1) and returns just the code.
 */
export function extractVerificationCode(input: string): string {
  const raw = input.trim();
  if (!raw) return "";

  let code = raw;
  const fromPath = raw.match(/\/verify\/([^/?#\s]+)/i);
  if (fromPath) {
    code = fromPath[1];
  } else if (/^[a-z][a-z0-9+.-]*:\/\//i.test(raw) || raw.includes("/")) {
    // Some other URL or path: take its last non-empty path segment.
    const path = raw.split(/[?#]/)[0];
    const segments = path.split("/").filter(Boolean);
    code = segments[segments.length - 1] ?? "";
  }

  try {
    code = decodeURIComponent(code);
  } catch {
    // keep as-is if it isn't valid percent-encoding
  }
  return code.trim();
}

export function VerifyBox() {
  const router = useRouter();
  const inputId = useId();
  const hintId = useId();
  const errorId = useId();
  const [value, setValue] = useState("");
  const [error, setError] = useState("");

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const code = extractVerificationCode(value);
    if (!code) {
      setError("Enter the verification code or paste the link printed on the document.");
      return;
    }
    setError("");
    router.push(`/verify/${encodeURIComponent(code)}`);
  }

  return (
    <form onSubmit={onSubmit} noValidate className="w-full">
      <label htmlFor={inputId} className="sr-only">
        Verification code or link
      </label>
      <div className="flex flex-col gap-3 sm:flex-row">
        <div className="relative flex-1">
          <ScanLine
            aria-hidden="true"
            className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-sky-600 dark:text-[#5C9BFF]"
          />
          <input
            id={inputId}
            type="text"
            inputMode="text"
            autoComplete="off"
            autoCapitalize="off"
            spellCheck={false}
            value={value}
            onChange={(e) => {
              setValue(e.target.value);
              if (error) setError("");
            }}
            placeholder="Verification code or link"
            aria-describedby={error ? `${hintId} ${errorId}` : hintId}
            aria-invalid={error ? true : undefined}
            className="h-14 w-full rounded-2xl border border-slate-300/80 bg-white/90 pl-12 pr-4 text-base text-slate-900 shadow-[0_1px_2px_rgb(15_23_42/0.05)] outline-none backdrop-blur transition placeholder:text-slate-500 focus:border-sky-500 focus:ring-4 focus:ring-sky-500/20 aria-[invalid=true]:border-red-400 dark:border-[#fff]/[0.12] dark:bg-[#0E0E10]/80"
          />
        </div>
        <button type="submit" className={`${primaryButton} h-14 rounded-2xl px-7 text-base`}>
          <Shine />
          Verify
          <ArrowRight
            aria-hidden="true"
            className="h-4 w-4 transition-transform duration-300 group-hover/btn:translate-x-0.5"
          />
        </button>
      </div>
      <p id={hintId} className="mt-3 text-sm text-slate-600">
        Scan the QR code on the document, or paste its verification link or code here.
      </p>
      <p id={errorId} role="alert" className="mt-2 min-h-5 text-sm text-red-700">
        {error}
      </p>
    </form>
  );
}
