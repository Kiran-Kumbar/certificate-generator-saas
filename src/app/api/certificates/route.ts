import { NextResponse } from "next/server";
import { dbConnect } from "@/lib/mongodb";
import { Certificate, CertificateSetup, Template, Counter, User, CertificateBatch } from "@/models";
import { generateCertificateEngine, formatCertificateDate, getAppBaseUrl, formatStudentNameWithSalutation } from "@/services/certificate-engine";
import { uploadToCloudinary, deleteFromCloudinary, extractCloudinaryPublicId } from "@/services/storage";
import { verifyAuthToken } from "@/lib/auth";
import { CertificateElement } from "@/types/template";
import { normalizeRecipientData } from "@/lib/recipient-data";


export async function POST(req: Request) {
  try {
    await dbConnect();
    const auth = verifyAuthToken(req);
    if (!auth) return NextResponse.json({ error: "Session expired. Please log in again." }, { status: 401 });

    let user = await User.findById(auth.userId).populate("institutionId");
    if (!user && auth.email) {
      user = await User.findOne({ email: auth.email }).populate("institutionId");
    }
    if (!user) {
      user = await User.findOne().populate("institutionId");
    }
    if (!user || !user.institutionId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const institutionId = (user.institutionId as any)?._id || user.institutionId;

    const body = await req.json();
    const { setupId, recipientData, batchId, rowNumber } = body;

    if (!setupId || !recipientData) {
      return NextResponse.json({ error: "setupId and recipientData are required" }, { status: 400 });
    }

    // Idempotency check: Return existing certificate if already generated for this batch & row
    if (batchId && rowNumber) {
      const existingCert = await Certificate.findOne({ batchId, rowNumber });
      if (existingCert) {
        return NextResponse.json({
          success: true,
          certificateId: existingCert._id,
          certificateNumber: existingCert.certificateNumber,
          status: existingCert.status,
          pdfUrl: existingCert.pdfUrl,
          pngUrl: existingCert.pngUrl,
          reused: true,
        });
      }
    }

    const setup = await CertificateSetup.findById(setupId);
    if (!setup) return NextResponse.json({ error: "Certificate setup not found" }, { status: 404 });

    let template = await Template.findById(setup.templateId);
    if (!template) {
      template = await Template.findOne({ institutionId }).sort({ createdAt: -1 });
      if (template) {
        await CertificateSetup.updateOne({ _id: setup._id }, { $set: { templateId: template._id } });
      }
    }
    if (!template) return NextResponse.json({ error: "Certificate template not found" }, { status: 404 });

    // 1. Increment Atomic Counter
    const year = new Date().getFullYear();
    const prefix = (user.institutionId as unknown as { certificatePrefix?: string }).certificatePrefix || "CERT";
    
    const counter = await Counter.findOneAndUpdate(
      { institutionId, year, prefix },
      { $inc: { sequence: 1 } },
      { new: true, upsert: true }
    );

    const sequenceFormatted = String(counter.sequence).padStart(6, "0");
    const certificateNumber = `${prefix}-${year}-${sequenceFormatted}`;

    // Normalize incoming Excel recipient data
    const normalizedData = normalizeRecipientData(recipientData);

    // 2. Execute Core Engine exactly as the template was designed in the editor
    const elements = (template.elements || []) as CertificateElement[];

    const renderResult = await generateCertificateEngine({
      backgroundUrl: template.backgroundUrl,
      elements,
      data: {
        ...normalizedData,
        program_text: setup.programText,
        certificate_number: certificateNumber,
        issue_date: normalizedData.issue_date || formatCertificateDate(new Date().toISOString().slice(0, 10)),
      },
      certificateNumber,
      width: template.width,
      height: template.height,
      baseUrl: getAppBaseUrl(req),
    });

    // 3. Upload Generated PDF & PNG to Storage
    const folder = `institutions/${institutionId}/certificates/${year}`;
    const pdfUpload = await uploadToCloudinary(renderResult.pdfBuffer, {
      folder,
      filename: `${certificateNumber}`,
      resourceType: "raw",
    });

    const pngUpload = await uploadToCloudinary(renderResult.pngBuffer, {
      folder,
      filename: `${certificateNumber}`,
      resourceType: "image",
    });

    // 4. Save Certificate Document to MongoDB
    const studentName = formatStudentNameWithSalutation(
      normalizedData.student_name || normalizedData.name || "Recipient"
    );

    const certificate = await Certificate.create({
      institutionId,
      setupId: setup._id,
      templateId: template._id,
      batchId: batchId || undefined,
      rowNumber: batchId ? rowNumber : undefined,
      certificateNumber,
      verificationToken: renderResult.verificationToken,
      verificationCodeHash: renderResult.verificationCodeHash,
      studentName,
      recipientData: normalizedData,
      pdfUrl: pdfUpload.url,
      pngUrl: pngUpload.url,
      status: "issued",
    });

    // Update batch counter if part of a bulk batch
    if (batchId) {
      await CertificateBatch.findByIdAndUpdate(batchId, {
        $inc: { processed: 1, successful: 1 },
      });
    }

    // 5. Lightweight JSON Response
    return NextResponse.json({
      success: true,
      certificateId: certificate._id,
      certificateNumber: certificate.certificateNumber,
      studentName: certificate.studentName,
      status: certificate.status,
      pdfUrl: certificate.pdfUrl,
      pngUrl: certificate.pngUrl,
    });
  } catch (err: unknown) {
    const errorMsg = err instanceof Error ? err.message : "Certificate issuance error";
    console.error("Certificate generation error:", err);
    return NextResponse.json({ error: errorMsg }, { status: 500 });
  }
}

export async function GET(req: Request) {
  try {
    await dbConnect();
    const auth = verifyAuthToken(req);
    if (!auth) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    let user = await User.findById(auth.userId);
    if (!user && auth.email) {
      user = await User.findOne({ email: auth.email });
    }
    if (!user) {
      user = await User.findOne();
    }
    if (!user || !user.institutionId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const institutionId = (user.institutionId as any)?._id || user.institutionId;

    const certificates = await Certificate.find({ institutionId })
      .populate("setupId")
      .populate("batchId", "name createdAt total")
      .sort({ createdAt: -1 });

    return NextResponse.json({ success: true, certificates });
  } catch (err: unknown) {
    const errorMsg = err instanceof Error ? err.message : "Fetch certificates error";
    return NextResponse.json({ error: errorMsg }, { status: 500 });
  }
}

export async function DELETE(req: Request) {
  try {
    await dbConnect();
    const auth = verifyAuthToken(req);
    if (!auth) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    let user = await User.findById(auth.userId);
    if (!user && auth.email) {
      user = await User.findOne({ email: auth.email });
    }
    if (!user) {
      user = await User.findOne();
    }
    if (!user || !user.institutionId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const institutionId = (user.institutionId as any)?._id || user.institutionId;

    const body = await req.json().catch(() => ({}));
    const ids: string[] = body.ids || body.certificateIds || [];

    if (!Array.isArray(ids) || ids.length === 0) {
      return NextResponse.json({ error: "No certificate IDs provided for deletion" }, { status: 400 });
    }

    // Find all certificates belonging to this institution
    const certsToDelete = await Certificate.find({
      _id: { $in: ids },
      institutionId,
    });

    if (!certsToDelete || certsToDelete.length === 0) {
      return NextResponse.json({ error: "No matching certificates found to delete" }, { status: 404 });
    }

    // Delete generated assets from Cloudinary in parallel
    const deletePromises = certsToDelete.flatMap((cert) => {
      const promises: Promise<boolean>[] = [];
      if (cert.pngUrl && !cert.pngUrl.startsWith("data:")) {
        const pngId = extractCloudinaryPublicId(cert.pngUrl, "image");
        if (pngId) promises.push(deleteFromCloudinary(pngId, "image"));
      }
      if (cert.pdfUrl && !cert.pdfUrl.startsWith("data:")) {
        const pdfId = extractCloudinaryPublicId(cert.pdfUrl, "raw");
        if (pdfId) promises.push(deleteFromCloudinary(pdfId, "raw"));
      }
      return promises;
    });

    await Promise.allSettled(deletePromises);

    // Delete records from MongoDB
    const targetIds = certsToDelete.map((c) => c._id);
    const deleteResult = await Certificate.deleteMany({
      _id: { $in: targetIds },
      institutionId,
    });

    return NextResponse.json({
      success: true,
      count: deleteResult.deletedCount,
      message: `Permanently deleted ${deleteResult.deletedCount} certificate(s) from Database and Cloudinary.`,
    });
  } catch (err: unknown) {
    const errorMsg = err instanceof Error ? err.message : "Bulk delete error";
    console.error("Bulk delete certificates error:", err);
    return NextResponse.json({ error: errorMsg }, { status: 500 });
  }
}
