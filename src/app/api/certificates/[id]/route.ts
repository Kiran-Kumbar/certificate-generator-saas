import { NextResponse } from "next/server";
import type mongoose from "mongoose";
import { Certificate, CertificateSetup } from "@/models";
import { getAppBaseUrl, formatStudentNameWithSalutation } from "@/services/certificate-engine";
import { formatCertificateDate } from "@/lib/format-date";
import { normalizeRecipientData } from "@/lib/recipient-data";
import { deleteFromCloudinary, extractCloudinaryPublicId } from "@/services/storage";
import { rerenderDocument } from "@/services/issue-document";
import { ApiError, apiError, isValidObjectId, requireSession } from "@/lib/tenant";

type Ctx = { params: Promise<{ id: string }> };

async function findScoped(id: string, institutionId: mongoose.Types.ObjectId) {
  if (!isValidObjectId(id)) throw new ApiError(404, "Certificate not found");
  const cert = await Certificate.findOne({ _id: id, institutionId });
  if (!cert) throw new ApiError(404, "Certificate not found");
  return cert;
}

export async function GET(req: Request, { params }: Ctx) {
  try {
    const session = await requireSession(req);
    const { id } = await params;
    const cert = await findScoped(id, session.institutionId);
    await cert.populate({ path: "setupId", match: { institutionId: session.institutionId } });
    return NextResponse.json({ success: true, certificate: cert });
  } catch (err: unknown) {
    return apiError(err, "Error fetching certificate");
  }
}

function setDateAliases(target: Record<string, unknown>, keys: string[], value: string) {
  for (const k of keys) target[k] = value;
}

export async function PUT(req: Request, { params }: Ctx) {
  try {
    const session = await requireSession(req, { roles: ["super_admin", "admin", "staff"] });
    const { id } = await params;
    const cert = await findScoped(id, session.institutionId);

    const body = await req.json().catch(() => ({}));
    const { studentName, status } = body;
    const recipientData = (body.recipientData || {}) as Record<string, unknown>;

    // Switching the design: the new setup must belong to this workspace.
    if (body.setupId !== undefined && String(body.setupId) !== String(cert.setupId)) {
      if (!isValidObjectId(body.setupId)) throw new ApiError(400, "Invalid document setup");
      const setup = await CertificateSetup.exists({ _id: body.setupId, institutionId: session.institutionId });
      if (!setup) throw new ApiError(404, "Document setup not found");
      cert.setupId = body.setupId;
    }

    const merged: Record<string, unknown> = { ...(cert.recipientData || {}), ...recipientData };
    if (typeof studentName === "string" && studentName.trim()) merged.student_name = studentName.trim();

    if (recipientData.start_date) {
      setDateAliases(merged, ["start_date", "START DATE", "Start Date", "from_date", "from"],
        formatCertificateDate(String(recipientData.start_date)));
    }
    if (recipientData.end_date) {
      setDateAliases(merged, ["end_date", "END DATE", "End Date", "to_date", "to", "completion_date", "COMPLETION DATE"],
        formatCertificateDate(String(recipientData.end_date)));
    }
    if (recipientData.issue_date) {
      const fIssue = formatCertificateDate(String(recipientData.issue_date));
      setDateAliases(merged, ["issue_date", "ISSUE DATE", "date", "DATE"], fIssue);
      const parsed = new Date(String(recipientData.issue_date));
      if (!isNaN(parsed.getTime())) cert.issuedAt = parsed;
    } else if (cert.issuedAt && !merged.issue_date) {
      setDateAliases(merged, ["issue_date", "ISSUE DATE", "date"], formatCertificateDate(cert.issuedAt));
    }

    const data = normalizeRecipientData(merged);
    cert.recipientData = data;
    cert.studentName = formatStudentNameWithSalutation(
      String((typeof studentName === "string" && studentName.trim()) || data.student_name || cert.studentName)
    );
    if (status && ["issued", "revoked", "draft"].includes(status)) cert.status = status;

    // Re-render with the edited data. If rendering fails nothing is saved, so the
    // record never disagrees with its PDF.
    await rerenderDocument(cert, session.institution, getAppBaseUrl(req));
    await cert.save();

    return NextResponse.json({ success: true, message: "Certificate updated", certificate: cert });
  } catch (err: unknown) {
    return apiError(err, "Error updating certificate");
  }
}

export async function DELETE(req: Request, { params }: Ctx) {
  try {
    const session = await requireSession(req, { roles: ["super_admin", "admin"] }); // deleting is admin-only, like applications/programs/assets
    const { id } = await params;
    const cert = await findScoped(id, session.institutionId);

    const pngId = cert.pngUrl ? extractCloudinaryPublicId(cert.pngUrl, "image") : null;
    const pdfId = cert.pdfUrl ? extractCloudinaryPublicId(cert.pdfUrl, "raw") : null;
    await Promise.allSettled([
      pngId ? deleteFromCloudinary(pngId, "image") : Promise.resolve(false),
      pdfId ? deleteFromCloudinary(pdfId, "raw") : Promise.resolve(false),
    ]);

    await Certificate.deleteOne({ _id: cert._id, institutionId: session.institutionId });
    return NextResponse.json({ success: true, message: "Certificate deleted" });
  } catch (err: unknown) {
    return apiError(err, "Delete error");
  }
}
