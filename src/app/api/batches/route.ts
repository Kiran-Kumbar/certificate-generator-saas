import { NextResponse } from "next/server";
import { CertificateBatch, Certificate, CertificateSetup } from "@/models";
import { ApiError, apiError, isValidObjectId, requireSession } from "@/lib/tenant";

const ROLES = { roles: ["super_admin", "admin", "staff"] as ("super_admin" | "admin" | "staff")[] };

export async function POST(req: Request) {
  try {
    const session = await requireSession(req, ROLES);
    const { setupId, name, total } = await req.json().catch(() => ({}));

    const totalNum = Math.floor(Number(total));
    if (!isValidObjectId(setupId) || !name || !Number.isFinite(totalNum) || totalNum <= 0) {
      throw new ApiError(400, "setupId, name, and total are required");
    }
    const setupExists = await CertificateSetup.exists({ _id: setupId, institutionId: session.institutionId });
    if (!setupExists) throw new ApiError(404, "Setup not found");

    const batch = await CertificateBatch.create({
      institutionId: session.institutionId,
      setupId,
      name: String(name).slice(0, 200),
      total: Math.min(totalNum, 100000),
      processed: 0,
      successful: 0,
      failed: 0,
      status: "processing",
      createdBy: session.userId,
    });

    return NextResponse.json({ success: true, batch });
  } catch (err: unknown) {
    return apiError(err, "Batch creation error");
  }
}

/** List Excel upload batches with the live number of certificates in each. */
export async function GET(req: Request) {
  try {
    const session = await requireSession(req, ROLES);

    const batches = await CertificateBatch.find({ institutionId: session.institutionId })
      .select("name total processed successful failed status setupId createdAt")
      .sort({ createdAt: -1 })
      .lean();

    const counts = await Certificate.aggregate([
      { $match: { institutionId: session.institutionId, batchId: { $exists: true, $ne: null } } },
      { $group: { _id: "$batchId", count: { $sum: 1 } } },
    ]);
    const countMap = new Map(counts.map((c) => [String(c._id), c.count as number]));

    return NextResponse.json({
      success: true,
      batches: batches.map((b) => ({ ...b, certificateCount: countMap.get(String(b._id)) || 0 })),
    });
  } catch (err: unknown) {
    return apiError(err, "Fetch batches error");
  }
}

/** Mark a batch finished (called by the client after the last row). */
export async function PATCH(req: Request) {
  try {
    const session = await requireSession(req, ROLES);
    const { batchId, failed } = await req.json().catch(() => ({}));
    if (!isValidObjectId(batchId)) throw new ApiError(400, "batchId is required");

    const failedCount = Math.max(0, Number(failed) || 0);
    const batch = await CertificateBatch.findOneAndUpdate(
      { _id: batchId, institutionId: session.institutionId },
      {
        $set: {
          failed: failedCount,
          status: failedCount > 0 ? "completed_with_errors" : "completed",
        },
      },
      { new: true }
    );
    if (!batch) throw new ApiError(404, "Batch not found");
    return NextResponse.json({ success: true, batch });
  } catch (err: unknown) {
    return apiError(err, "Batch update error");
  }
}
