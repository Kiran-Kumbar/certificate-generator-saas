import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { SESSION_COOKIE, verifyTokenString } from "@/lib/auth";

function sessionRole(request: NextRequest): string | null {
  try {
    const payload = verifyTokenString(request.cookies.get(SESSION_COOKIE)?.value);
    if (!payload) return null;
    const role = payload.role || "admin";
    // A super admin linked to a tenant is a legacy mis-promotion: treat as tenant admin.
    return role === "super_admin" && payload.institutionId ? "admin" : role;
  } catch {
    return null;
  }
}

export function proxy(request: NextRequest) {
  const host = request.headers.get("host") || "";

  // Canonicalize old Vercel domain traffic to the official domain.
  if (host.includes("vercel.app")) {
    const targetUrl = new URL(request.url);
    targetUrl.protocol = "https:";
    targetUrl.host = "smc.onqeva.in";
    targetUrl.port = "";
    return NextResponse.redirect(targetUrl, 301);
  }

  const { pathname, search } = request.nextUrl;
  const needsSession = pathname.startsWith("/dashboard") || pathname.startsWith("/super-admin");

  if (needsSession) {
    const role = sessionRole(request);
    if (!role) {
      const loginUrl = new URL("/login", request.url);
      loginUrl.searchParams.set("from", pathname + search);
      const res = NextResponse.redirect(loginUrl);
      if (request.cookies.get(SESSION_COOKIE)) res.cookies.delete(SESSION_COOKIE);
      return res;
    }
    if (pathname.startsWith("/super-admin") && role !== "super_admin") {
      return NextResponse.redirect(new URL("/dashboard", request.url));
    }
    return NextResponse.next();
  }

  if (pathname === "/login") {
    const role = sessionRole(request);
    if (role) {
      return NextResponse.redirect(new URL(role === "super_admin" ? "/super-admin" : "/dashboard", request.url));
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!api|_next/static|_next/image|favicon.ico|.*\\.(?:png|jpg|jpeg|svg|webp|ico|ttf|woff2?)$).*)"],
};
