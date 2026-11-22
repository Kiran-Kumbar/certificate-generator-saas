import { NextResponse } from "next/server";
import { Institution } from "@/models";
import { ApiError, apiError, ensureInstitutionSlug, publicBranding, requireSession, slugify } from "@/lib/tenant";
import { cleanBrandingPatch, cleanCode, cleanEmail, cleanUrl, str } from "@/lib/validate";
import { persistInlineImage } from "@/services/storage";

/** Tenant profile and branding (the tenant's own workspace only). */
export async function GET(req: Request) {
  try {
    const session = await requireSession(req);
    const inst = session.institution;
    await ensureInstitutionSlug(inst);
    return NextResponse.json({
      success: true,
      settings: {
        ...publicBranding(inst),
        _id: inst._id,
        certificatePrefix: inst.certificatePrefix,
        status: inst.status,
      },
      canEdit: session.role !== "staff",
    });
  } catch (err: unknown) {
    return apiError(err, "Fetch settings error");
  }
}

export async function PATCH(req: Request) {
  try {
    const session = await requireSession(req, { roles: ["super_admin", "admin"] });
    const inst = session.institution;
    const body = await req.json().catch(() => ({}));

    const set: Record<string, unknown> = {};
    if (body.name !== undefined) {
      const name = str(body.name, 160);
      if (!name) throw new ApiError(400, "Institution name is required");
      set.name = name;
    }
    if (body.email !== undefined) set.email = cleanEmail(body.email, "Institution email");
    if (body.phone !== undefined) set.phone = str(body.phone, 40);
    if (body.website !== undefined) set.website = cleanUrl(body.website, "Website");
    if (body.address !== undefined) set.address = str(body.address, 300);
    if (body.certificatePrefix !== undefined) set.certificatePrefix = cleanCode(body.certificatePrefix);
    if (body.slug !== undefined) {
      const slug = slugify(str(body.slug, 60));
      if (!slug) throw new ApiError(400, "Public link handle is required");
      if (await Institution.exists({ slug, _id: { $ne: inst._id } })) {
        throw new ApiError(409, `Public link /apply/${slug} is already taken`);
      }
      set.slug = slug;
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

    const updated = Object.keys(set).length
      ? await Institution.findByIdAndUpdate(inst._id, { $set: set }, { new: true })
      : inst;
    if (!updated) throw new ApiError(404, "Institution not found");

    return NextResponse.json({
      success: true,
      settings: { ...publicBranding(updated), _id: updated._id, certificatePrefix: updated.certificatePrefix },
    });
  } catch (err: unknown) {
    return apiError(err, "Update settings error");
  }
}
