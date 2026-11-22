import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { dbConnect } from "@/lib/mongodb";
import { Institution, User } from "@/models";
import { setActAsCookie, setSessionCookie, signSessionToken } from "@/lib/auth";
import { demoteTenantSuperAdmin } from "@/lib/tenant";

/**
 * First-run bootstrap: when no super admin exists yet and SUPER_ADMIN_EMAIL /
 * SUPER_ADMIN_PASSWORD are configured, signing in with exactly those creates the
 * platform owner account. Nothing is hardcoded.
 */
async function maybeBootstrapSuperAdmin(email: string, password: string) {
  const envEmail = process.env.SUPER_ADMIN_EMAIL?.trim().toLowerCase();
  const envPassword = process.env.SUPER_ADMIN_PASSWORD;
  if (!envEmail || !envPassword || envPassword.length < 8) return null;
  if (email !== envEmail || password !== envPassword) return null;
  // Only a super admin with no tenant counts as the platform owner.
  if (await User.exists({ role: "super_admin", institutionId: null })) return null;

  const existing = await User.findOne({ email });
  if (existing) {
    existing.role = "super_admin";
    existing.passwordHash = await bcrypt.hash(password, 10);
    existing.status = "active";
    await existing.save();
    return existing;
  }
  return User.create({
    name: "Platform Owner",
    email,
    passwordHash: await bcrypt.hash(password, 10),
    role: "super_admin",
    status: "active",
  });
}

export async function POST(req: Request) {
  try {
    await dbConnect();
    const body = await req.json().catch(() => ({}));
    const email = String(body.email || "").trim().toLowerCase();
    const password = String(body.password || "");

    if (!email || !password) {
      return NextResponse.json({ error: "Email and password are required" }, { status: 400 });
    }

    let user = await User.findOne({ email });
    if (!user) user = await maybeBootstrapSuperAdmin(email, password);

    const invalid = NextResponse.json({ error: "Incorrect email or password" }, { status: 401 });
    if (!user) {
      await bcrypt.compare(password, "$2a$10$CwTycUXWue0Thq9StjUM0uJ8.FMxvQZ5r5Jmhs9DCSDrUm0Ra9rRe");
      return invalid;
    }
    if (!(await bcrypt.compare(password, user.passwordHash))) return invalid;

    if (user.status !== "active") {
      return NextResponse.json({ error: "This account is suspended. Contact your administrator." }, { status: 403 });
    }

    await demoteTenantSuperAdmin(user);

    if (user.role !== "super_admin") {
      const inst = user.institutionId ? await Institution.findById(user.institutionId) : null;
      if (!inst) {
        return NextResponse.json({ error: "Your account is not linked to an institution." }, { status: 403 });
      }
      if (inst.status !== "active") {
        return NextResponse.json({ error: "This institution's workspace is suspended. Contact support." }, { status: 403 });
      }
    }

    const token = signSessionToken({
      userId: String(user._id),
      institutionId: user.institutionId ? String(user.institutionId) : "",
      role: user.role,
      name: user.name,
      email: user.email,
    });

    const response = NextResponse.json({
      success: true,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        institutionId: user.institutionId,
      },
      redirectTo: user.role === "super_admin" && !user.institutionId ? "/super-admin" : "/dashboard",
    });
    setSessionCookie(response, token);
    setActAsCookie(response, null);
    return response;
  } catch (err: unknown) {
    console.error("Login error", err);
    return NextResponse.json({ error: "Could not sign in. Please try again." }, { status: 500 });
  }
}
