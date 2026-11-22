import { NextResponse } from "next/server";
import crypto from "crypto";
import { dbConnect } from "@/lib/mongodb";
import { Certificate, Institution } from "@/models";
import { publicBranding } from "@/lib/tenant";

/** Fields that are internal bookkeeping and never shown on the public page. */
const HIDDEN_KEYS = /^(email|student_email|phone|mobile|contact|password|_.*|issuedAt)$/i;

export async function GET(_req: Request, { params }: { params: Promise<{ code: string }> }) {
  try {
    await dbConnect();
    const { code } = await params;
    if (!code) return NextResponse.json({ error: "Verification code required" }, { status: 400 });

    const cleanCode = decodeURIComponent(code)
      .trim()
      .replace(/[\r\n\t\s]+/g, "")
      .replace(/^\/?verify\//, "")
      .slice(0, 200);

    const verificationCodeHash = crypto.createHash("sha256").update(cleanCode).digest("hex");
    const certificate = await Certificate.findOne({
      $or: [{ verificationCodeHash }, { verificationToken: cleanCode }, { certificateNumber: cleanCode }],
    });

    if (!certificate) {
      return NextResponse.json({ verified: false, message: "Certificate not found or invalid code" }, { status: 404 });
    }

    const inst = await Institution.findById(certificate.institutionId);
    const token = encodeURIComponent(certificate.verificationToken || "");
    const fileUrl = (url: string | undefined, kind: "pdf" | "png") =>
      !url ? "" : url.startsWith("data:") ? `/api/certificates/${certificate._id}/${kind}?t=${token}` : url;

    const recipientData: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(certificate.recipientData || {})) {
      if (!HIDDEN_KEYS.test(k)) recipientData[k] = v;
    }

    return NextResponse.json({
      verified: true,
      status: certificate.status,
      documentType: certificate.documentType || "certificate",
      certificateNumber: certificate.certificateNumber,
      studentName: certificate.studentName,
      issuedAt: certificate.issuedAt,
      pdfUrl: fileUrl(certificate.pdfUrl, "pdf"),
      pngUrl: fileUrl(certificate.pngUrl, "png"),
      recipientData,
      institution: inst
        ? { ...publicBranding(inst), email: undefined, phone: undefined, address: undefined }
        : { name: "Unknown issuer", code: "" },
    });
  } catch (err: unknown) {
    console.error("Verification error", err);
    return NextResponse.json({ error: "Verification is unavailable right now" }, { status: 500 });
  }
}
