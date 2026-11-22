import { NextResponse } from "next/server";
import { Certificate } from "@/models";
import { ApiError, apiError, isValidObjectId, publicBranding, requireSession, type TenantSession } from "@/lib/tenant";
import { getAppBaseUrl } from "@/services/certificate-engine";
import { brandedEmailHtml, isEmailConfigured, sendMail } from "@/services/mailer";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

async function loadDocument(req: Request, session: TenantSession, params: Promise<{ id: string }>) {
  const { id } = await params;
  if (!isValidObjectId(id)) throw new ApiError(404, "Certificate not found");
  const cert = await Certificate.findOne({ _id: id, institutionId: session.institutionId });
  if (!cert) throw new ApiError(404, "Certificate not found");
  return cert;
}

function buildEmail(req: Request, session: TenantSession, cert: InstanceType<typeof Certificate>) {
  const brand = publicBranding(session.institution);
  const data = (cert.recipientData || {}) as Record<string, unknown>;
  const s = (k: string) => (typeof data[k] === "string" || typeof data[k] === "number" ? String(data[k]).trim() : "");
  const isOffer = cert.documentType === "offer_letter";
  const name = cert.studentName || s("student_name") || "there";
  const program = s("program_name") || s("domain") || s("course") || (isOffer ? "our program" : "your program");
  const baseUrl = getAppBaseUrl(req);
  const token = encodeURIComponent(cert.verificationToken || "");
  const verifyUrl = `${baseUrl}/verify/${token}`;
  const pdfUrl = `${baseUrl}/api/certificates/${cert._id}/pdf?t=${token}`;
  const term = s("start_date") && s("end_date") ? `${s("start_date")} – ${s("end_date")}` : s("start_date");

  const subject = isOffer
    ? `Your offer letter from ${brand.name}`
    : `Your certificate from ${brand.name}${program ? ` – ${program}` : ""}`;

  const html = brandedEmailHtml({
    brand,
    baseUrl,
    heading: isOffer ? "Welcome aboard" : "Congratulations!",
    greeting: `Dear ${name},`,
    paragraphs: isOffer
      ? [
          `We're pleased to share your offer letter for ${program} at ${brand.name}.`,
          "Please review the details below and keep this letter for your records. You can download a PDF copy or verify it online at any time.",
        ]
      : [
          `Congratulations on successfully completing ${program} at ${brand.name}.`,
          "Your certificate is attached as a secure link below. Share the verification link with employers or institutions – it confirms the certificate is genuine.",
        ],
    facts: [
      [isOffer ? "Reference no." : "Certificate no.", cert.certificateNumber],
      ["Program", program],
      ["College", s("college_name")],
      ["Duration", term],
      ["Status", cert.status === "revoked" ? "Revoked" : "Verified"],
    ],
    primaryAction: { label: isOffer ? "View offer letter" : "View & verify", href: verifyUrl },
    secondaryAction: { label: "Download PDF", href: pdfUrl },
    footnote: "Scanning the QR code on the document opens this same verified record.",
  });

  const recipient = s("student_email") || s("email") || cert.lastEmailedTo || "";
  return { subject, html, verifyUrl, pdfUrl, recipient, brand, isOffer, name, program };
}

/** Preview of the email that would be sent for this document. */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const session = await requireSession(req, { roles: ["super_admin", "admin", "staff"] });
    const cert = await loadDocument(req, session, params);
    const e = buildEmail(req, session, cert);
    return NextResponse.json({
      success: true,
      configured: isEmailConfigured(),
      emailPreview: {
        to: e.recipient,
        subject: e.subject,
        html: e.html,
        studentName: cert.studentName,
        certificateNumber: cert.certificateNumber,
        verifyUrl: e.verifyUrl,
        pdfUrl: e.pdfUrl,
      },
    });
  } catch (err: unknown) {
    return apiError(err, "Error building email preview");
  }
}

/**
 * Send the document to the recipient. When no email provider is configured, returns
 * `sent: false` with a ready-made mailto link so staff can send it from their own mail app.
 */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const session = await requireSession(req, { roles: ["super_admin", "admin", "staff"] });
    const cert = await loadDocument(req, session, params);
    if (cert.status === "revoked") throw new ApiError(409, "This document is revoked. Restore it before emailing.");

    const body = await req.json().catch(() => ({}));
    const e = buildEmail(req, session, cert);
    const to = String(body.to || e.recipient || "").trim().toLowerCase();
    if (!EMAIL_RE.test(to) || to.length > 254) throw new ApiError(400, "Enter a valid recipient email address.");

    const result = await sendMail({
      to,
      subject: e.subject,
      html: e.html,
      fromName: e.brand.name,
      replyTo: e.brand.email || undefined,
    });

    if (!result.sent && result.reason !== "not_configured") {
      throw new ApiError(502, "The email provider rejected the message. Please try again later.");
    }

    const mailBody = [
      `Dear ${e.name},`,
      "",
      e.isOffer
        ? `Please find your offer letter for ${e.program} at ${e.brand.name}.`
        : `Congratulations on completing ${e.program} at ${e.brand.name}!`,
      "",
      `View & verify: ${e.verifyUrl}`,
      `Download PDF: ${e.pdfUrl}`,
      "",
      `Regards,`,
      e.brand.name,
    ].join("\n");
    const mailto = `mailto:${encodeURIComponent(to)}?subject=${encodeURIComponent(e.subject)}&body=${encodeURIComponent(mailBody)}`;

    await Certificate.updateOne(
      { _id: cert._id, institutionId: session.institutionId },
      { $set: { lastEmailedTo: to, lastEmailedAt: new Date() } }
    );

    return NextResponse.json({
      success: true,
      sent: result.sent,
      configured: result.reason !== "not_configured",
      to,
      mailto,
      message: result.sent
        ? `Sent to ${to}`
        : "Email delivery isn't configured. Opening your mail app with the message ready to send.",
      dispatchedAt: new Date().toISOString(),
    });
  } catch (err: unknown) {
    return apiError(err, "Error sending email");
  }
}
