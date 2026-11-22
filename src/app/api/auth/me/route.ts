import { NextResponse } from "next/server";
import { apiError, ensureInstitutionSlug, publicBranding, requireSession } from "@/lib/tenant";

export async function GET(req: Request) {
  try {
    const session = await requireSession(req, { allowNoTenant: true });
    const inst = session.institution;
    if (inst) await ensureInstitutionSlug(inst);

    return NextResponse.json({
      success: true,
      user: {
        id: session.userId,
        name: session.user.name,
        email: session.user.email,
        role: session.role,
      },
      isSuperAdmin: session.isSuperAdmin,
      actingAs: session.actingAs,
      institution: inst
        ? {
            _id: inst._id,
            status: inst.status,
            certificatePrefix: inst.certificatePrefix,
            ...publicBranding(inst),
          }
        : null,
    });
  } catch (err: unknown) {
    return apiError(err, "Session error");
  }
}
