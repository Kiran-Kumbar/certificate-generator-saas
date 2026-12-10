import { NextResponse } from "next/server";
import { Certificate, CertificateBatch } from "@/models";
import { getAppBaseUrl } from "@/services/certificate-engine";
import { deleteFromCloudinary, extractCloudinaryPublicId } from "@/services/storage";
import { issueDocument } from "@/services/issue-document";
import { ApiError, apiError, isValidObjectId, requireSession } from "@/lib/tenant";

export async function POST(req: Request) {
  try {
    const session = await requireSession(req, { roles: ["super_admin", "admin", "staff"] });
    const body = await req.json().catch(() => ({}));
    const { setupId, recipientData, batchId, rowNumber } = body;

    if (!isValidObjectId(setupId) || !recipientData || typeof recipientData !== "object") {
      throw new ApiError(400, "Choose a document setup and fill in the recipient details");
    }
    if (batchId !== undefined && batchId !== null && batchId !== "") {
      if (!isValidObjectId(batchId)) throw new ApiError(400, "Invalid batch");
      const batch = await CertificateBatch.exists({ _id: batchId, institutionId: session.institutionId });
      if (!batch) throw new ApiError(404, "Batch not found");
    }

    const { doc, reused } = await issueDocument({
      institution: session.institution,
      setupId,
      recipientData,
      baseUrl: getAppBaseUrl(req),
      documentType: body.documentType === "offer_letter" ? "offer_letter" : undefined,
      batchId: batchId || undefined,
      rowNumber: Number(rowNumber) || undefined,
    });

    return NextResponse.json({
      success: true,
      certificateId: doc._id,
      certificateNumber: doc.certificateNumber,
      studentName: doc.studentName,
      status: doc.status,
      pdfUrl: doc.pdfUrl,
      pngUrl: doc.pngUrl,
      reused,
    });
  } catch (err: unknown) {
    return apiError(err, "Certificate issuance error");
  }
}

export async function GET(req: Request) {
  try {
    const session = await requireSession(req);
    const type = new URL(req.url).searchParams.get("type");

    const filter: Record<string, unknown> = { institutionId: session.institutionId };
    if (type === "offer_letter") filter.documentType = "offer_letter";
    else if (type !== "all") filter.documentType = { $ne: "offer_letter" };

    const certificates = await Certificate.find(filter)
      .populate({ path: "setupId", match: { institutionId: session.institutionId } })
      .populate({ path: "batchId", select: "name createdAt total", match: { institutionId: session.institutionId } })
      .sort({ createdAt: -1 })
      .lean();

    return NextResponse.json({ success: true, certificates });
  } catch (err: unknown) {
    return apiError(err, "Fetch certificates error");
  }
}

export async function DELETE(req: Request) {
  try {
    const session = await requireSession(req, { roles: ["super_admin", "admin"] }); // deleting is admin-only, like applications/programs/assets
    const institutionId = session.institutionId;
    const body = await req.json().catch(() => ({}));
    const ids: unknown = body.ids || body.certificateIds || [];

    if (!Array.isArray(ids) || ids.length === 0) throw new ApiError(400, "No certificate IDs provided for deletion");
    const validIds = ids.filter(isValidObjectId);

    const certsToDelete = await Certificate.find({ _id: { $in: validIds }, institutionId });
    if (certsToDelete.length === 0) throw new ApiError(404, "No matching certificates found to delete");

    await Promise.allSettled(
      certsToDelete.flatMap((cert) => {
        const jobs: Promise<boolean>[] = [];
        const pngId = cert.pngUrl ? extractCloudinaryPublicId(cert.pngUrl, "image") : null;
        const pdfId = cert.pdfUrl ? extractCloudinaryPublicId(cert.pdfUrl, "raw") : null;
        if (pngId) jobs.push(deleteFromCloudinary(pngId, "image"));
        if (pdfId) jobs.push(deleteFromCloudinary(pdfId, "raw"));
        return jobs;
      })
    );

    const deleteResult = await Certificate.deleteMany({
      _id: { $in: certsToDelete.map((c) => c._id) },
      institutionId,
    });

    return NextResponse.json({
      success: true,
      count: deleteResult.deletedCount,
      message: `Deleted ${deleteResult.deletedCount} document(s).`,
    });
  } catch (err: unknown) {
    return apiError(err, "Bulk delete error");
  }
}
