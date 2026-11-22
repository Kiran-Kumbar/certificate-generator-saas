import crypto from "crypto";
import jwt from "jsonwebtoken";

export const SESSION_COOKIE = "token";
/** Super admins can "enter" a tenant workspace; this cookie holds that tenant id. */
export const ACT_AS_COOKIE = "act_as";
export const SESSION_MAX_AGE = 7 * 24 * 60 * 60;

let cachedSecret: string | null = null;

/**
 * JWT signing secret. Uses JWT_SECRET when set. Without it, derives a private
 * secret from MONGODB_URI (never a hardcoded, public string) so tokens can't be
 * forged by anyone who has read the source code.
 */
export function getJwtSecret(): string {
  if (cachedSecret) return cachedSecret;
  const explicit = process.env.JWT_SECRET?.trim();
  if (explicit) {
    cachedSecret = explicit;
    return cachedSecret;
  }
  const seed = process.env.MONGODB_URI;
  if (!seed) {
    throw new Error("JWT_SECRET (or MONGODB_URI) must be configured");
  }
  if (process.env.NODE_ENV === "production") {
    console.warn("JWT_SECRET is not set; deriving a secret from MONGODB_URI. Set JWT_SECRET explicitly.");
  }
  cachedSecret = crypto.createHash("sha256").update(`onqeva-session:${seed}`).digest("hex");
  return cachedSecret;
}

export interface JWTPayload {
  userId: string;
  institutionId: string;
  role: string;
  name: string;
  email: string;
}

export function signSessionToken(payload: JWTPayload): string {
  return jwt.sign(payload, getJwtSecret(), { expiresIn: SESSION_MAX_AGE });
}

function readCookie(cookieHeader: string, name: string): string | null {
  for (const part of cookieHeader.split(";")) {
    const [k, ...rest] = part.trim().split("=");
    if (k === name) return decodeURIComponent(rest.join("="));
  }
  return null;
}

export function getRequestCookie(req: Request, name: string): string | null {
  return readCookie(req.headers.get("cookie") || "", name);
}

export function extractAuthToken(req: Request): string | null {
  const fromCookie = getRequestCookie(req, SESSION_COOKIE);
  if (fromCookie) return fromCookie;

  const authHeader = req.headers.get("authorization");
  if (authHeader && authHeader.startsWith("Bearer ")) {
    return authHeader.substring(7);
  }
  return null;
}

export function verifyTokenString(token: string | null | undefined): JWTPayload | null {
  if (!token) return null;
  try {
    return jwt.verify(token, getJwtSecret()) as JWTPayload;
  } catch {
    return null;
  }
}

type CookieJar = {
  cookies: {
    set: (name: string, value: string, opts: Record<string, unknown>) => unknown;
  };
};

const baseCookie = () => ({
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax" as const,
  path: "/",
});

export function setSessionCookie(res: CookieJar, token: string) {
  res.cookies.set(SESSION_COOKIE, token, { ...baseCookie(), maxAge: SESSION_MAX_AGE });
}

export function setActAsCookie(res: CookieJar, institutionId: string | null) {
  if (institutionId) {
    res.cookies.set(ACT_AS_COOKIE, institutionId, { ...baseCookie(), maxAge: 12 * 60 * 60 });
  } else {
    res.cookies.set(ACT_AS_COOKIE, "", { ...baseCookie(), expires: new Date(0) });
  }
}

export function clearSessionCookies(res: CookieJar) {
  res.cookies.set(SESSION_COOKIE, "", { ...baseCookie(), expires: new Date(0) });
  setActAsCookie(res, null);
}

/** Verifies the session token on a request. No fallbacks: no token means no session. */
export function verifyAuthToken(req: Request): JWTPayload | null {
  return verifyTokenString(extractAuthToken(req));
}
