import { ApiError } from "@/lib/tenant";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const HEX_RE = /^#[0-9a-f]{6}$/i;

export function str(value: unknown, max = 300): string {
  return String(value ?? "").trim().slice(0, max);
}

export function requireStr(value: unknown, label: string, max = 300): string {
  const s = str(value, max);
  if (!s) throw new ApiError(400, `${label} is required`);
  return s;
}

export function cleanEmail(value: unknown, label = "Email"): string {
  const email = str(value, 200).toLowerCase();
  if (!EMAIL_RE.test(email)) throw new ApiError(400, `${label} is not a valid email address`);
  return email;
}

export function optionalEmail(value: unknown, label = "Email"): string {
  const s = str(value, 200);
  return s ? cleanEmail(s, label) : "";
}

export function cleanPassword(value: unknown): string {
  const pw = String(value ?? "");
  if (pw.length < 8) throw new ApiError(400, "Password must be at least 8 characters");
  if (pw.length > 128) throw new ApiError(400, "Password is too long");
  if (!/[A-Za-z]/.test(pw) || !/[0-9]/.test(pw)) {
    throw new ApiError(400, "Password must contain letters and numbers");
  }
  return pw;
}

export function cleanCode(value: unknown): string {
  const code = str(value, 12).toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (code.length < 2) throw new ApiError(400, "Short code must be 2–12 letters or numbers");
  return code;
}

export function cleanHex(value: unknown): string | undefined {
  const s = str(value, 7);
  if (!s) return undefined;
  if (!HEX_RE.test(s)) throw new ApiError(400, "Colours must be hex values like #0A5CE6");
  return s.toUpperCase();
}

export function cleanUrl(value: unknown, label = "Link"): string {
  const raw = String(value ?? "").trim();
  if (/^data:image\/(png|jpe?g|webp|svg\+xml);base64,/i.test(raw)) {
    if (raw.length > 4_000_000) throw new ApiError(413, `${label} image is too large (max 3 MB)`);
    return raw;
  }
  const s = str(value, 500);
  if (!s) return "";
  if (s.startsWith("/") && !s.startsWith("//")) return s;
  try {
    const u = new URL(/^https?:\/\//i.test(s) ? s : `https://${s}`);
    if (u.protocol !== "https:" && u.protocol !== "http:") throw new Error();
    return u.toString().replace(/\/$/, "");
  } catch {
    throw new ApiError(400, `${label} is not a valid URL`);
  }
}

/** Branding fields shared by super-admin tenant edits and tenant settings. */
export function cleanBrandingPatch(raw: unknown): Record<string, string> {
  const b = (raw || {}) as Record<string, unknown>;
  const out: Record<string, string> = {};
  if (b.logoUrl !== undefined) out["branding.logoUrl"] = cleanUrl(b.logoUrl, "Logo");
  if (b.primaryColor !== undefined) out["branding.primaryColor"] = cleanHex(b.primaryColor) || "";
  if (b.accentColor !== undefined) out["branding.accentColor"] = cleanHex(b.accentColor) || "";
  if (b.tagline !== undefined) out["branding.tagline"] = str(b.tagline, 160);
  return out;
}
