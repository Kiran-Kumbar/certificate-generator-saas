import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { Application, Certificate, Institution, Program, User } from "@/models";
import { ApiError, apiError, isValidObjectId, publicBranding, requireSession, slugify } from "@/lib/tenant";
import { cleanBrandingPatch, cleanCode, cleanEmail, cleanPassword, cleanUrl, str } from "@/lib/validate";
import { persistInlineImage } from "@/services/storage";

type Ctx = { params: Promise<{ id: string }> };

async function loadTenant(id: string) {
  if (!isValidObjectId(id)) throw new ApiError(404, "Institution not found");
  const inst = await Institution.findById(id);
  if (!inst) throw new ApiError(404, "Institution not found");
  return inst;
}

export async function GET(req: Request, { params }: Ctx) {
  try {
    await requireSession(req, { roles: ["super_admin"], allowNoTenant: true });
    const { id } = await params;
    const inst = await loadTenant(id);

    const [users, certificates, offerLetters, applications, programs] = await Promise.all([
      User.find({ institutionId: inst._id }).select("name email role status createdAt").sort({ createdAt: 1 }).lean(),
      Certificate.countDocuments({ institutionId: inst._id, documentType: { $ne: "offer_letter" } }),
      Certificate.countDocuments({ institutionId: inst._id, documentType: "offer_letter" }),
      Application.countDocuments({ institutionId: inst._id }),
      Program.countDocuments({ institutionId: inst._id }),
    ]);

    return NextResponse.json({
      success: true,
      tenant: {
        _id: inst._id,
        name: inst.name,
        code: inst.code,
        slug: inst.slug || "",
        email: inst.email,
        phone: inst.phone || "",
        website: inst.website || "",
        address: inst.address || "",
        certificatePrefix: inst.certificatePrefix,
        status: inst.status,
        createdAt: inst.createdAt,
        branding: publicBranding(inst),
      },
      users,
      counts: { certificates, offerLetters, applications, programs, users: users.length },
    });
  } catch (err: unknown) {
    return apiError(err, "Fetch tenant error");
  }
}

/**
 * Update a tenant. Body may contain any of: profile fields, `status`, `branding`,
 * `resetPassword: { userId, password }`, `addUser: { name, email, password, role }`,
 * `userStatus: { userId, status }`.
 */
export async function PATCH(req: Request, { params }: Ctx) {
  try {
    await requireSession(req, { roles: ["super_admin"], allowNoTenant: true });
    const { id } = await params;
    const inst = await loadTenant(id);
    const body = await req.json().catch(() => ({}));

    const set: Record<string, unknown> = {};
    if (body.name !== undefined) {
      const name = str(body.name, 160);
      if (!name) throw new ApiError(400, "Institution name is required");
      set.name = name;
    }
    if (body.code !== undefined) {
      const code = cleanCode(body.code);
      if (code !== inst.code && (await Institution.exists({ code, _id: { $ne: inst._id } }))) {
        throw new ApiError(409, `Short code ${code} is already taken`);
      }
      set.code = code;
    }
    if (body.slug !== undefined) {
      const slug = slugify(str(body.slug, 60));
      if (!slug) throw new ApiError(400, "Public link handle is required");
      if (await Institution.exists({ slug, _id: { $ne: inst._id } })) {
        throw new ApiError(409, `Public link /apply/${slug} is already taken`);
      }
      set.slug = slug;
    }
    if (body.email !== undefined) set.email = cleanEmail(body.email, "Institution email");
    if (body.phone !== undefined) set.phone = str(body.phone, 40);
    if (body.website !== undefined) set.website = cleanUrl(body.website, "Website");
    if (body.address !== undefined) set.address = str(body.address, 300);
    if (body.certificatePrefix !== undefined) set.certificatePrefix = cleanCode(body.certificatePrefix);
    if (body.status !== undefined) {
      if (body.status !== "active" && body.status !== "suspended") throw new ApiError(400, "Invalid status");
      set.status = body.status;
    }
    if (body.branding !== undefined) {
      const branding = cleanBrandingPatch(body.branding);
      if (branding["branding.logoUrl"]?.startsWith("data:")) {
        branding["branding.logoUrl"] = await persistInlineImage(
          branding["branding.logoUrl"],
          `institutions/${inst._id}/branding`,
          `logo-${Date.now()}`
        );
      }
      Object.assign(set, branding);
    }

    if (Object.keys(set).length) await Institution.updateOne({ _id: inst._id }, { $set: set });

    if (body.resetPassword) {
      const { userId, password } = body.resetPassword as { userId?: string; password?: string };
      if (!isValidObjectId(userId)) throw new ApiError(400, "Choose a user");
      const hash = await bcrypt.hash(cleanPassword(password), 10);
      const res = await User.updateOne({ _id: userId, institutionId: inst._id }, { $set: { passwordHash: hash } });
      if (res.matchedCount === 0) throw new ApiError(404, "User not found in this institution");
    }

    if (body.userStatus) {
      const { userId, status } = body.userStatus as { userId?: string; status?: string };
      if (!isValidObjectId(userId)) throw new ApiError(400, "Choose a user");
      if (status !== "active" && status !== "suspended") throw new ApiError(400, "Invalid status");
      const res = await User.updateOne(
        { _id: userId, institutionId: inst._id, role: { $ne: "super_admin" } },
        { $set: { status } }
      );
      if (res.matchedCount === 0) throw new ApiError(404, "User not found in this institution");
    }

    if (body.addUser) {
      const u = body.addUser as Record<string, unknown>;
      const email = cleanEmail(u.email);
      if (await User.exists({ email })) throw new ApiError(409, `${email} already has an account`);
      const name = str(u.name, 120);
      if (!name) throw new ApiError(400, "User name is required");
      await User.create({
        institutionId: inst._id,
        name,
        email,
        passwordHash: await bcrypt.hash(cleanPassword(u.password), 10),
        role: u.role === "staff" ? "staff" : "admin",
        status: "active",
      });
    }

    return NextResponse.json({ success: true });
  } catch (err: unknown) {
    return apiError(err, "Update tenant error");
  }
}
