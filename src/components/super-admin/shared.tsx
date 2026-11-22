"use client";

import { useRef, useState } from "react";
import { Eye, EyeOff, ImagePlus, Trash2, Wand2 } from "lucide-react";
import { Button, Field, Input, TenantLogo, readImageFile } from "@/components/ui/kit";
import { useToast } from "@/components/ui/toast";
import { cn } from "@/lib/utils";

/* ------------------------------- Types ------------------------------- */

export type TenantStatus = "active" | "suspended";

export interface TenantBranding {
  name: string;
  code: string;
  slug: string;
  logoUrl: string;
  primaryColor: string;
  accentColor: string;
  tagline: string;
  website: string;
  email: string;
  phone: string;
  address: string;
}

export interface TenantCounts {
  certificates: number;
  offerLetters: number;
  applications: number;
  programs: number;
  users: number;
}

export interface TenantRow {
  _id: string;
  name: string;
  code: string;
  slug: string;
  email: string;
  phone: string;
  website: string;
  status: TenantStatus;
  createdAt: string;
  branding: TenantBranding;
  counts: TenantCounts;
}

export interface PlatformStats {
  totalInstitutions: number;
  activeInstitutions: number;
  totalCertificates: number;
  totalOfferLetters: number;
  totalApplications: number;
  totalUsers: number;
}

export interface TenantDetail {
  _id: string;
  name: string;
  code: string;
  slug: string;
  email: string;
  phone: string;
  website: string;
  address: string;
  certificatePrefix: string;
  status: TenantStatus;
  createdAt: string;
  branding: TenantBranding;
}

export interface TenantUser {
  _id: string;
  name: string;
  email: string;
  role: "super_admin" | "admin" | "staff";
  status: TenantStatus;
  createdAt: string;
}

/* ------------------------------ Helpers ------------------------------ */

export const DEFAULT_PRIMARY = "#0A5CE6";
export const DEFAULT_ACCENT = "#00A8FF";
const HEX_RE = /^#[0-9a-f]{6}$/i;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/** JSON fetch that throws the API's `error` message on failure. */
export async function api<T = Record<string, unknown>>(url: string, init?: { method?: string; body?: unknown }): Promise<T> {
  const res = await fetch(url, {
    method: init?.method || "GET",
    cache: "no-store",
    headers: init?.body !== undefined ? { "Content-Type": "application/json" } : undefined,
    body: init?.body !== undefined ? JSON.stringify(init.body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data?.success === false) {
    throw new Error(data?.error || (res.status === 403 ? "You don't have access to this" : "Something went wrong. Try again."));
  }
  return data as T;
}

export const isHex = (v: string) => HEX_RE.test(v);
export const isEmail = (v: string) => EMAIL_RE.test(v.trim());

/** Mirrors the server's `cleanCode`: uppercase letters and digits, max 12. */
export const toCode = (v: string) => v.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 12);

/** Mirrors the server's `slugify` for previewing public links. */
export function toSlug(v: string) {
  return v
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
}

/** Same rules as the server's `cleanPassword`. Returns an error message or "". */
export function passwordProblem(pw: string): string {
  if (pw.length < 8) return "Use at least 8 characters";
  if (pw.length > 128) return "Password is too long";
  if (!/[A-Za-z]/.test(pw) || !/[0-9]/.test(pw)) return "Use both letters and numbers";
  return "";
}

/** Random, readable password that always satisfies the server rules. */
export function generatePassword(length = 14): string {
  const lower = "abcdefghijkmnpqrstuvwxyz";
  const upper = "ABCDEFGHJKLMNPQRSTUVWXYZ";
  const digits = "23456789";
  const all = lower + upper + digits;
  const rand = new Uint32Array(length);
  crypto.getRandomValues(rand);
  const chars = Array.from(rand, (n) => all[n % all.length]);
  chars[0] = upper[rand[0] % upper.length];
  chars[1] = lower[rand[1] % lower.length];
  chars[2] = digits[rand[2] % digits.length];
  chars[3] = digits[rand[3] % digits.length];
  // shuffle so the guaranteed classes aren't always first
  for (let i = chars.length - 1; i > 0; i--) {
    const j = rand[i] % (i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join("");
}

export function appOrigin() {
  return typeof window === "undefined" ? "" : window.location.origin;
}

export function plural(n: number, one: string, many = `${one}s`) {
  return `${n.toLocaleString("en-IN")} ${n === 1 ? one : many}`;
}

/* ---------------------------- Form pieces ---------------------------- */

export function FormSection({ title, description, children }: { title: string; description?: string; children: React.ReactNode }) {
  return (
    <section className="space-y-4">
      <div>
        <h3 className="text-[13px] font-semibold uppercase tracking-[0.06em] text-slate-500">{title}</h3>
        {description && <p className="mt-0.5 text-[13px] text-slate-500 leading-relaxed">{description}</p>}
      </div>
      {children}
    </section>
  );
}

export function ColorField({
  id,
  label,
  value,
  onChange,
  fallback,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (v: string) => void;
  fallback: string;
}) {
  const valid = !value || isHex(value);
  return (
    <Field label={label} htmlFor={id} error={valid ? undefined : "Use a hex value like #0A5CE6"}>
      <div className="flex items-center gap-2">
        <label
          className="relative h-10 w-12 shrink-0 cursor-pointer overflow-hidden rounded-[10px] ring-1 ring-inset ring-slate-200 shadow-xs max-sm:h-11"
          style={{ background: isHex(value) ? value : fallback }}
        >
          <span className="sr-only">Pick {label.toLowerCase()}</span>
          <input
            type="color"
            value={isHex(value) ? value.toLowerCase() : fallback.toLowerCase()}
            onChange={(e) => onChange(e.target.value.toUpperCase())}
            className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
          />
        </label>
        <Input
          id={id}
          value={value}
          placeholder={fallback}
          maxLength={7}
          invalid={!valid}
          className="font-mono uppercase max-sm:h-11"
          onChange={(e) => {
            let v = e.target.value.trim();
            if (v && !v.startsWith("#")) v = `#${v}`;
            onChange(v.toUpperCase());
          }}
        />
      </div>
    </Field>
  );
}

export function LogoPicker({
  name,
  logoUrl,
  color,
  onChange,
}: {
  name: string;
  logoUrl: string;
  color: string;
  onChange: (dataUrl: string) => void;
}) {
  const toast = useToast();
  const fileRef = useRef<HTMLInputElement>(null);
  return (
    <div className="flex items-center gap-4">
      <TenantLogo key={logoUrl} name={name || "New institute"} logoUrl={logoUrl} color={color} size={64} className="rounded-[14px]" />
      <div className="min-w-0 space-y-2">
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" size="sm" className="max-sm:h-11" icon={<ImagePlus size={14} />} onClick={() => fileRef.current?.click()}>
            {logoUrl ? "Replace logo" : "Upload logo"}
          </Button>
          {logoUrl && (
            <Button variant="ghost" size="sm" className="max-sm:h-11" icon={<Trash2 size={14} />} onClick={() => onChange("")}>
              Remove
            </Button>
          )}
        </div>
        <p className="text-xs text-slate-500">PNG, JPG, WEBP or SVG, up to 2 MB. Square works best.</p>
      </div>
      <input
        ref={fileRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/svg+xml"
        className="hidden"
        onChange={async (e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (!file) return;
          try {
            onChange(await readImageFile(file));
          } catch (err) {
            toast.error(err instanceof Error ? err.message : "Couldn't read that image");
          }
        }}
      />
    </div>
  );
}

/** Small live preview of how a tenant's branding reads on their public pages. */
export function BrandPreview({
  name,
  tagline,
  logoUrl,
  primary,
  accent,
  className,
}: {
  name: string;
  tagline: string;
  logoUrl: string;
  primary: string;
  accent: string;
  className?: string;
}) {
  const p = isHex(primary) ? primary : DEFAULT_PRIMARY;
  const a = isHex(accent) ? accent : DEFAULT_ACCENT;
  return (
    <div className={cn("overflow-hidden rounded-[14px] border border-slate-200/80 bg-white shadow-xs", className)} aria-label="Branding preview">
      <div className="h-1.5" style={{ background: `linear-gradient(90deg, ${p}, ${a})` }} />
      <div className="p-4">
        <div className="flex items-center gap-3">
          <TenantLogo key={logoUrl} name={name || "Institute"} logoUrl={logoUrl} color={p} size={40} />
          <div className="min-w-0">
            <div className="truncate text-[14px] font-semibold tracking-tight text-slate-900">{name || "Institute name"}</div>
            <div className="truncate text-[12px] text-slate-500">{tagline || "Your tagline appears here"}</div>
          </div>
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <span className="inline-flex h-8 items-center rounded-[9px] px-3 text-[12px] font-medium text-white shadow-sm" style={{ background: p }}>
            Apply now
          </span>
          <span
            className="inline-flex h-8 items-center rounded-[9px] px-3 text-[12px] font-medium"
            style={{ color: p, background: `color-mix(in oklab, ${p} 10%, white)` }}
          >
            View programs
          </span>
          <span className="ml-auto inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-500">
            <span className="h-3 w-3 rounded-full ring-1 ring-black/5" style={{ background: p }} />
            <span className="h-3 w-3 rounded-full ring-1 ring-black/5" style={{ background: a }} />
          </span>
        </div>
      </div>
    </div>
  );
}

export function PasswordInput({
  id,
  value,
  onChange,
  invalid,
  placeholder = "At least 8 characters, letters and numbers",
  onGenerate,
}: {
  id: string;
  value: string;
  onChange: (v: string) => void;
  invalid?: boolean;
  placeholder?: string;
  onGenerate?: () => void;
}) {
  const [show, setShow] = useState(false);
  return (
    <div className="flex items-center gap-2">
      <div className="relative min-w-0 flex-1">
        <Input
          id={id}
          type={show ? "text" : "password"}
          autoComplete="new-password"
          value={value}
          invalid={invalid}
          placeholder={placeholder}
          className="pr-11 font-mono max-sm:h-11"
          onChange={(e) => onChange(e.target.value)}
        />
        <button
          type="button"
          onClick={() => setShow((s) => !s)}
          aria-label={show ? "Hide password" : "Show password"}
          className="absolute right-1 top-1/2 -translate-y-1/2 inline-flex h-9 w-9 items-center justify-center rounded-[8px] text-slate-400 hover:bg-slate-100 hover:text-slate-700"
        >
          {show ? <EyeOff size={16} /> : <Eye size={16} />}
        </button>
      </div>
      {onGenerate && (
        <Button
          variant="secondary"
          className="max-sm:h-11"
          icon={<Wand2 size={15} />}
          onClick={() => {
            onGenerate();
            setShow(true);
          }}
        >
          Generate
        </Button>
      )}
    </div>
  );
}
