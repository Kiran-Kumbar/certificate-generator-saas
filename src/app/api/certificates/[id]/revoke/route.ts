import { NextResponse } from "next/server";
import { Certificate } from "@/models";
import { ApiError, apiError, isValidObjectId, requireSession } from "@/lib/tenant";

/** Revoke (or with `{ restore: true }`, re-issue) a document in the current workspace. */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const session = await requireSession(req, { roles: ["super_admin", "admin", "staff"] });
    const { id } = await params;
    if (!isValidObjectId(id)) throw new ApiError(404, "Certificate not found");
    const body = await req.json().catch(() => ({}));

    const cert = await Certificate.findOneAndUpdate(
      { _id: id, institutionId: session.institutionId },
      { $set: { status: body.restore ? "issued" : "revoked" } },
      { new: true }
    );
    if (!cert) throw new ApiError(404, "Certificate not found");

    return NextResponse.json({
      success: true,
      message: body.restore ? "Certificate restored" : "Certificate revoked",
      certificate: cert,
    });
  } catch (err: unknown) {
    return apiError(err, "Revocation error");
  }
}
