import mongoose from "mongoose";
import { NextResponse } from "next/server";
import { dbConnect } from "@/lib/mongodb";
import { ACT_AS_COOKIE, getRequestCookie, verifyAuthToken } from "@/lib/auth";
import { Institution, User, type IInstitution, type IUser } from "@/models";

export type Role = "super_admin" | "admin" | "staff";

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export interface TenantSession {
  user: IUser;
  userId: mongoose.Types.ObjectId;
  role: Role;
  isSuperAdmin: boolean;
  /** Tenant every query in this request must be scoped to. */
  institutionId: mongoose.Types.ObjectId;
  institution: IInstitution;
  /** True when a super admin is working inside another tenant's workspace. */
  actingAs: boolean;
}

export function isValidObjectId(id: unknown): id is string {
  return typeof id === "string" && mongoose.Types.ObjectId.isValid(id) && /^[a-f0-9]{24}$/i.test(id);
}

/**
 * The platform owner (super admin) never belongs to a tenant. Older builds promoted some
 * tenant accounts (e.g. a customer's admin login) to super_admin; any super_admin that is
 * linked to an institution is put back to being that institution's admin.
 */
export async function demoteTenantSuperAdmin(user: IUser): Promise<void> {
  if (user.role !== "super_admin" || !user.institutionId) return;
  await User.updateOne({ _id: user._id, role: "super_admin" }, { $set: { role: "admin" } });
  user.role = "admin";
}

/**
 * Resolve and validate the signed-in user and the tenant they work in.
 * Every tenant-scoped API route must call this and filter by `institutionId`.
 */
export async function requireSession(
  req: Request,
  opts: { roles?: Role[]; allowNoTenant?: boolean } = {}
): Promise<TenantSession> {
  await dbConnect();
  const auth = verifyAuthToken(req);
  if (!auth || !isValidObjectId(String(auth.userId))) {
    throw new ApiError(401, "Session expired. Please sign in again.");
  }

  const user = await User.findById(auth.userId);
  if (!user || user.status !== "active") {
    throw new ApiError(401, "Your account is not active. Please sign in again.");
  }
  await demoteTenantSuperAdmin(user);

  const role = user.role as Role;
  const isSuperAdmin = role === "super_admin";
  if (opts.roles && !opts.roles.includes(role)) {
    throw new ApiError(403, "You don't have permission to do this.");
  }

  let tenantId: string | null = user.institutionId ? String(user.institutionId) : null;
  let actingAs = false;
  if (isSuperAdmin) {
    const actAs = getRequestCookie(req, ACT_AS_COOKIE);
    if (actAs && isValidObjectId(actAs) && actAs !== tenantId) {
      tenantId = actAs;
      actingAs = true;
    }
  }

  if (!tenantId) {
    if (opts.allowNoTenant && isSuperAdmin) {
      return {
        user,
        userId: user._id as mongoose.Types.ObjectId,
        role,
        isSuperAdmin,
        institutionId: null as unknown as mongoose.Types.ObjectId,
        institution: null as unknown as IInstitution,
        actingAs: false,
      };
    }
    throw new ApiError(403, "Your account is not linked to an institution.");
  }

  const institution = await Institution.findById(tenantId);
  if (!institution) throw new ApiError(403, "Institution not found.");
  if (institution.status !== "active" && !isSuperAdmin) {
    throw new ApiError(403, "This institution's workspace is suspended. Contact support.");
  }

  return {
    user,
    userId: user._id as mongoose.Types.ObjectId,
    role,
    isSuperAdmin,
    institutionId: institution._id as mongoose.Types.ObjectId,
    institution,
    actingAs,
  };
}

/** Uniform JSON error response for route handlers. */
export function apiError(err: unknown, fallback = "Something went wrong"): NextResponse {
  if (err instanceof ApiError) {
    return NextResponse.json({ error: err.message }, { status: err.status });
  }
  const e = err as { name?: string; code?: number; message?: string };
  if (e?.name === "CastError") {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  if (e?.code === 11000) {
    return NextResponse.json({ error: "A record with these details already exists." }, { status: 409 });
  }
  if (e?.name === "ValidationError") {
    return NextResponse.json({ error: e.message || "Invalid data" }, { status: 400 });
  }
  console.error(fallback, err);
  return NextResponse.json({ error: err instanceof Error ? err.message : fallback }, { status: 500 });
}

/** Public view of a tenant's brand, safe to expose on public pages. */
export const DEFAULT_PRIMARY = "#0A5CE6";
export const DEFAULT_ACCENT = "#00A8FF";

function isLegacySoftmusk(inst: IInstitution) {
  return inst.code === "SM" || /softmusk/i.test(inst.name || "");
}

export function publicBranding(inst: IInstitution) {
  return {
    name: inst.name,
    code: inst.code,
    slug: inst.slug || inst.code.toLowerCase(),
    logoUrl: inst.branding?.logoUrl || (isLegacySoftmusk(inst) ? "/softmusk-logo.png" : ""),
    primaryColor: inst.branding?.primaryColor || DEFAULT_PRIMARY,
    accentColor: inst.branding?.accentColor || DEFAULT_ACCENT,
    tagline: inst.branding?.tagline || "",
    website: inst.website || "",
    email: inst.email || "",
    phone: inst.phone || "",
    address: inst.address || "",
  };
}

/** Make sure a tenant has a public slug (older tenants were created without one). */
export async function ensureInstitutionSlug(inst: IInstitution): Promise<string> {
  if (inst.slug) return inst.slug;
  const base = slugify(inst.code || inst.name) || "institute";
  let candidate = base;
  for (let i = 2; await Institution.exists({ slug: candidate, _id: { $ne: inst._id } }); i++) {
    candidate = `${base}-${i}`;
  }
  inst.slug = candidate;
  await Institution.updateOne({ _id: inst._id }, { $set: { slug: candidate } });
  return candidate;
}

export function slugify(input: string): string {
  return String(input || "")
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
}
