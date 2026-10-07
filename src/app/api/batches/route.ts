import { NextResponse } from "next/server";
import { dbConnect } from "@/lib/mongodb";
import { CertificateBatch, Certificate, User } from "@/models";
import { verifyAuthToken } from "@/lib/auth";

async function resolveUser(req: Request) {
  const auth = verifyAuthToken(req);
  if (!auth) return null;
  let user = await User.findById(auth.userId);
  if (!user && auth.email) user = await User.findOne({ email: auth.email });
  if (!user) user = await User.findOne();
  if (!user || !user.institutionId) return null;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const institutionId = (user.institutionId as any)?._id || user.institutionId;
  return { user, institutionId };
}

export async function POST(req: Request) {
  try {
    await dbConnect();
    const ctx = await resolveUser(req);
    if (!ctx) return NextResponse.json({ error: "Session expired. Please log in again." }, { status: 401 });

    const { setupId, name, total } = await req.json();

    if (!setupId || !name || !total) {
      return NextResponse.json({ error: "setupId, name, and total are required" }, { status: 400 });
    }

    const batch = await CertificateBatch.create({
      institutionId: ctx.institutionId,
      setupId,
      name: String(name).slice(0, 200),
      total,
      processed: 0,
      successful: 0,
      failed: 0,
      status: "processing",
      createdBy: ctx.user._id,
    });

    return NextResponse.json({ success: true, batch });
  } catch (err: unknown) {
    const errorMsg = err instanceof Error ? err.message : "Batch creation error";
    return NextResponse.json({ error: errorMsg }, { status: 500 });
  }
}

/** List Excel upload batches with the live number of certificates in each. */
export async function GET(req: Request) {
  try {
    await dbConnect();
    const ctx = await resolveUser(req);
    if (!ctx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const batches = await CertificateBatch.find({ institutionId: ctx.institutionId })
      .select("name total processed successful failed status setupId createdAt")
      .sort({ createdAt: -1 })
      .lean();

    const counts = await Certificate.aggregate([
      { $match: { institutionId: ctx.institutionId, batchId: { $exists: true, $ne: null } } },
      { $group: { _id: "$batchId", count: { $sum: 1 } } },
    ]);
    const countMap = new Map(counts.map((c) => [String(c._id), c.count as number]));

    return NextResponse.json({
      success: true,
      batches: batches.map((b) => ({ ...b, certificateCount: countMap.get(String(b._id)) || 0 })),
    });
  } catch (err: unknown) {
    const errorMsg = err instanceof Error ? err.message : "Fetch batches error";
    return NextResponse.json({ error: errorMsg }, { status: 500 });
  }
}

/** Mark a batch finished (called by the client after the last row). */
export async function PATCH(req: Request) {
  try {
    await dbConnect();
    const ctx = await resolveUser(req);
    if (!ctx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const { batchId, failed } = await req.json();
    if (!batchId) return NextResponse.json({ error: "batchId is required" }, { status: 400 });

    const failedCount = Math.max(0, Number(failed) || 0);
    const batch = await CertificateBatch.findOneAndUpdate(
      { _id: batchId, institutionId: ctx.institutionId },
      {
        $set: {
          failed: failedCount,
          status: failedCount > 0 ? "completed_with_errors" : "completed",
        },
      },
      { new: true }
    );
    if (!batch) return NextResponse.json({ error: "Batch not found" }, { status: 404 });
    return NextResponse.json({ success: true, batch });
  } catch (err: unknown) {
    const errorMsg = err instanceof Error ? err.message : "Batch update error";
    return NextResponse.json({ error: errorMsg }, { status: 500 });
  }
}
