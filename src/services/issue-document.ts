import mongoose from "mongoose";
import {
  Certificate,
  CertificateBatch,
  CertificateSetup,
  Counter,
  Template,
  type DocumentKind,
  type ICertificate,
  type ICertificateSetup,
  type IInstitution,
} from "@/models";
import {
  formatCertificateDate,
  formatStudentNameWithSalutation,
  generateCertificateEngine,
} from "@/services/certificate-engine";
import { uploadToCloudinary } from "@/services/storage";
import { normalizeRecipientData } from "@/lib/recipient-data";
import { ApiError } from "@/lib/tenant";
import type { CertificateElement } from "@/types/template";

export interface IssueDocumentInput {
  institution: IInstitution;
  setupId: string | mongoose.Types.ObjectId;
  recipientData: Record<string, unknown>;
  baseUrl: string;
  documentType?: DocumentKind;
  batchId?: string;
  rowNumber?: number;
  applicationId?: mongoose.Types.ObjectId;
  programId?: mongoose.Types.ObjectId;
}

/** Load a setup and its template, both strictly inside the given tenant. */
export async function loadSetupAndTemplate(
  institutionId: mongoose.Types.ObjectId,
  setupId: string | mongoose.Types.ObjectId
) {
  const setup = await CertificateSetup.findOne({ _id: setupId, institutionId });
  if (!setup) throw new ApiError(404, "Document setup not found");

  let template = setup.templateId
    ? await Template.findOne({ _id: setup.templateId, institutionId })
    : null;
  if (!template) {
    template = await Template.findOne({ institutionId, kind: setup.kind || "certificate" }).sort({ createdAt: -1 });
    if (!template) template = await Template.findOne({ institutionId }).sort({ createdAt: -1 });
    if (template) {
      await CertificateSetup.updateOne({ _id: setup._id }, { $set: { templateId: template._id } });
    }
  }
  if (!template) throw new ApiError(404, "No template found. Create a template first.");
  return { setup, template };
}

/** Atomic, per-tenant document number, e.g. SM-2026-000042 or SM-OL-2026-000007. */
export async function nextDocumentNumber(institution: IInstitution, documentType: DocumentKind) {
  const year = new Date().getFullYear();
  const base = (institution.certificatePrefix || institution.code || "CERT").toUpperCase();
  const prefix = documentType === "offer_letter" ? `${base}-OL` : base;
  const counter = await Counter.findOneAndUpdate(
    { institutionId: institution._id, year, prefix },
    { $inc: { sequence: 1 } },
    { new: true, upsert: true }
  );
  return `${prefix}-${year}-${String(counter.sequence).padStart(6, "0")}`;
}

function renderData(
  setup: ICertificateSetup,
  data: Record<string, unknown>,
  documentNumber: string,
  institution: IInstitution
) {
  return {
    ...data,
    program_text: setup.programText,
    certificate_number: documentNumber,
    document_number: documentNumber,
    institution_name: institution.name,
    issue_date: data.issue_date || formatCertificateDate(new Date().toISOString().slice(0, 10)),
  };
}

/**
 * Render a certificate or offer letter with the tenant's template, upload it and
 * save the record. Used by single issue, Excel bulk issue and the application flow.
 */
export async function issueDocument(input: IssueDocumentInput): Promise<{ doc: ICertificate; reused: boolean }> {
  const institutionId = input.institution._id as mongoose.Types.ObjectId;
  const documentType = input.documentType || "certificate";

  if (input.batchId && input.rowNumber) {
    const existing = await Certificate.findOne({ institutionId, batchId: input.batchId, rowNumber: input.rowNumber });
    if (existing) return { doc: existing, reused: true };
  }

  const { setup, template } = await loadSetupAndTemplate(institutionId, input.setupId);
  const documentNumber = await nextDocumentNumber(input.institution, documentType);
  const normalizedData = normalizeRecipientData(input.recipientData || {});

  const render = await generateCertificateEngine({
    backgroundUrl: template.backgroundUrl,
    elements: (template.elements || []) as CertificateElement[],
    data: renderData(setup, normalizedData, documentNumber, input.institution),
    certificateNumber: documentNumber,
    width: template.width,
    height: template.height,
    baseUrl: input.baseUrl,
  });

  const year = new Date().getFullYear();
  const folder = `institutions/${institutionId}/${documentType === "offer_letter" ? "offer-letters" : "certificates"}/${year}`;
  const [pdfUpload, pngUpload] = await Promise.all([
    uploadToCloudinary(render.pdfBuffer, { folder, filename: documentNumber, resourceType: "raw" }),
    uploadToCloudinary(render.pngBuffer, { folder, filename: documentNumber, resourceType: "image" }),
  ]);

  const studentName = formatStudentNameWithSalutation(
    String(normalizedData.student_name || normalizedData.name || "Recipient")
  );

  const doc = await Certificate.create({
    institutionId,
    setupId: setup._id,
    templateId: template._id,
    batchId: input.batchId || undefined,
    rowNumber: input.batchId ? input.rowNumber : undefined,
    documentType,
    applicationId: input.applicationId,
    programId: input.programId,
    certificateNumber: documentNumber,
    verificationToken: render.verificationToken,
    verificationCodeHash: render.verificationCodeHash,
    studentName,
    recipientData: normalizedData,
    pdfUrl: pdfUpload.url,
    pngUrl: pngUpload.url,
    status: "issued",
  });

  if (input.batchId) {
    await CertificateBatch.updateOne(
      { _id: input.batchId, institutionId },
      { $inc: { processed: 1, successful: 1 } }
    );
  }

  return { doc, reused: false };
}

/**
 * Re-render an existing document after its data changed. Keeps its number and
 * verification token so printed QR codes stay valid.
 */
export async function rerenderDocument(cert: ICertificate, institution: IInstitution, baseUrl: string) {
  const institutionId = institution._id as mongoose.Types.ObjectId;
  const { setup, template } = await loadSetupAndTemplate(institutionId, cert.setupId);
  const data = cert.recipientData || {};

  const render = await generateCertificateEngine({
    backgroundUrl: template.backgroundUrl,
    elements: (template.elements || []) as CertificateElement[],
    data: {
      ...renderData(setup, data, cert.certificateNumber, institution),
      issuedAt: cert.issuedAt,
      issue_date: data.issue_date || formatCertificateDate(cert.issuedAt),
    },
    certificateNumber: cert.certificateNumber,
    width: template.width,
    height: template.height,
    baseUrl,
    verificationToken: cert.verificationToken || undefined,
  });

  const year = new Date(cert.issuedAt || Date.now()).getFullYear();
  const kindFolder = cert.documentType === "offer_letter" ? "offer-letters" : "certificates";
  const folder = `institutions/${institutionId}/${kindFolder}/${year}`;
  const [pdfUpload, pngUpload] = await Promise.all([
    uploadToCloudinary(render.pdfBuffer, { folder, filename: cert.certificateNumber, resourceType: "raw" }),
    uploadToCloudinary(render.pngBuffer, { folder, filename: cert.certificateNumber, resourceType: "image" }),
  ]);

  cert.templateId = template._id as mongoose.Types.ObjectId;
  cert.pdfUrl = pdfUpload.url;
  cert.pngUrl = pngUpload.url;
  cert.verificationToken = render.verificationToken;
  cert.verificationCodeHash = render.verificationCodeHash;
}
