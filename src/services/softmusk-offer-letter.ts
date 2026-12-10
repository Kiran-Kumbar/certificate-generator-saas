import mongoose from "mongoose";
import { Certificate, CertificateBatch, CertificateSetup, Program, Template, type IInstitution } from "@/models";
import { runOnce } from "@/lib/once";
import { isSoftmuskTenant, SOFTMUSK_OFFER_NAME } from "@/services/starter-kit";
import type { CertificateElement } from "@/types/template";

/**
 * Softmusk's official internship offer letter, rebuilt from their signed PDF.
 * Logo, signature, stamp and footer rule are baked into the background at their
 * exact spots; every line of text is a vector element placed on the PDF's baselines.
 * Each line that holds student data shrinks to fit its own line, so long names or
 * college names never push the letter onto a second page.
 */

const BACKGROUND_URL = "/templates/softmusk-offer-letter-bg.png";
const BACKGROUND_ID = "local/templates/softmusk-offer-letter-bg";
const PAGE_W = 595.28;
const PAGE_H = 841.89;

const LEFT = 71.2;
const TEXT_W = 459; // left margin to the footer rule's right end
const INK = "#202124";
const BLUE = "#1236B5";

export const SOFTMUSK_OFFER_INTRO =
  "Greetings from Softmusk Info Pvt. Ltd.! We are pleased to offer you an internship opportunity with " +
  "<b>Softmusk Info Pvt. Ltd.</b> We welcome you to undertake the internship with our organization " +
  "subject to the terms and conditions mentioned in this letter.";

const TERMS = [
  "1. Maintain professional conduct, punctuality, discipline, and regular participation throughout the internship.",
  "2. Follow the instructions, guidance, and work schedule communicated by the assigned company mentor.",
  "3. Keep all company, client, project, and technical information strictly confidential.",
  "4. Use company resources, systems, software, and credentials only for authorized internship activities.",
  "5. Complete assigned tasks, practical activities, and project work within the timelines communicated by the mentor.",
  "6. Softmusk Info Pvt. Ltd. may withdraw this offer in case of misconduct, confidentiality breach, repeated absence, or violation of company policies.",
  "7. This offer does not guarantee permanent employment or a stipend. Any stipend or other arrangement, if applicable, will be communicated separately in writing.",
  "8. An internship completion certificate may be issued subject to satisfactory completion of assigned requirements and company clearance.",
].join("\n");

const CLOSING =
  "Please confirm your acceptance of this offer by signing and returning a copy of this letter. " +
  "We look forward to having you as an intern and wish you a productive learning experience.";

const r2 = (n: number) => Math.round(n * 100) / 100;

interface LineOpts {
  size?: number;
  bold?: boolean;
  italic?: boolean;
  color?: string;
  align?: "left" | "center" | "right";
  x?: number;
  width?: number;
  minFontSize?: number;
}

/** One line of text whose baseline lands where the PDF's did. Shrinks, never wraps. */
function line(id: string, content: string, baseline: number, o: LineOpts = {}): CertificateElement {
  const size = o.size ?? 9.2;
  const height = r2(size * 1.35);
  // The engine centres a single line: baseline = top + height / 2 + 0.35 * size
  const y = r2(baseline - height / 2 - 0.35 * size);
  return {
    id,
    type: "text",
    content,
    position: { x: o.x ?? LEFT, y, width: o.width ?? TEXT_W, height },
    style: {
      fontFamily: "Helvetica",
      fontSize: size,
      fontWeight: o.bold ? 700 : 400,
      ...(o.italic ? { fontStyle: "italic" as const } : {}),
      textAlign: o.align ?? "left",
      color: o.color ?? INK,
      lineHeight: 1.35,
    },
    smartFit: { enabled: true, maxLines: 1, minFontSize: o.minFontSize ?? 5.5, wordWrap: false },
  } as CertificateElement;
}

/** A wrapped paragraph whose first baseline and line pitch match the PDF. */
function block(
  id: string,
  content: string,
  firstBaseline: number,
  lines: number,
  size: number,
  pitch: number,
  extra: Partial<CertificateElement> = {}
): CertificateElement {
  const height = r2(lines * pitch + 1);
  const textHeight = (lines - 1) * pitch + size;
  // The engine centres a multi-line block: first baseline = top + (height - textHeight) / 2 + 0.78 * size
  const y = r2(firstBaseline - 0.78 * size - (height - textHeight) / 2);
  return {
    id,
    type: "text",
    content,
    position: { x: LEFT, y, width: TEXT_W, height },
    style: {
      fontFamily: "Helvetica",
      fontSize: size,
      fontWeight: 400,
      textAlign: "left",
      color: INK,
      lineHeight: r2(pitch / size),
    },
    smartFit: { enabled: true, maxLines: lines + 2, minFontSize: r2(size * 0.8), wordWrap: true },
    ...extra,
  } as CertificateElement;
}

export function softmuskOfferLetterElements(): CertificateElement[] {
  const center = { align: "center" as const, x: 48, width: PAGE_W - 96 };
  return [
    line("ol_company", "SOFTMUSK INFO PVT. LTD.", 146.89, { size: 10.5, bold: true, color: "#171717", ...center }),
    line("ol_tagline", "Serving IT to Serve You..", 158.19, { size: 8.8, italic: true, color: BLUE, ...center }),
    line("ol_title", "INTERNSHIP OFFER LETTER", 191.4, { size: 14, bold: true, color: BLUE, ...center }),

    line("ol_date", "<b>Date:</b> {{issue_date}}", 211.6),
    line("ol_to", "<b>To,</b>", 230.0),
    line("ol_to_name", "{{student_name_plain}}", 242.4),
    line("ol_to_reg", "Reg. No.: {{reg_no}}", 254.8),
    line("ol_to_dept", "Department: {{dept}}", 267.2),
    line("ol_to_college", "{{college_name}}", 279.6),

    line("ol_subject", "<b>Subject: Offer of Internship</b>", 298.0),
    line("ol_dear", "Dear {{student_name_plain}},", 316.4),
    // Intro paragraph comes from the setup's text, so staff can edit it on the Setups page.
    block("ol_intro", SOFTMUSK_OFFER_INTRO, 334.8, 3, 9.2, 12.4, {
      type: "variable",
      variableKey: "program_text",
    } as Partial<CertificateElement>),

    line("ol_start", "<b>Internship commencement date:</b> {{start_date}}", 378.0),
    line("ol_duration", "<b>Duration:</b> {{duration}}", 390.4),
    line("ol_college", "<b>College:</b> {{college_name}}", 402.8),
    line("ol_dept", "<b>Department:</b> {{dept}}", 415.2),
    line("ol_reg", "<b>Registration number:</b> {{reg_no}}", 427.6),

    line("ol_terms_title", "<b>Terms and conditions:</b>", 446.0),
    block("ol_terms", TERMS, 464.0, 11, 8.8, 11.3),
    block("ol_closing", CLOSING, 593.7, 2, 9.2, 12.4),

    line("ol_regards", "Warm regards,", 624.5),
    line("ol_for", "<b>For Softmusk Info Pvt. Ltd.</b>", 636.9),
    line("ol_signatory", "<b>Authorized Signatory</b>", 661.7),
    line("ol_signatory_co", "Softmusk Info Pvt. Ltd.", 674.1),

    // Verification QR sits in the empty space between the signature and the stamp.
    { id: "ol_qr", type: "qr", position: { x: 272.64, y: 694, width: 50, height: 50 } } as CertificateElement,
    line("ol_qr_label", "Scan to verify  |  {{certificate_number}}", 751, {
      size: 6,
      color: "#6B7280",
      align: "center",
      x: 197.64,
      width: 200,
    }),

    line("ol_footer", "www.softmusk.com  |  service@softmusk.com", 819.21, { size: 8, color: "#555B66", ...center }),
  ];
}

const OFFER_VARIABLES = [
  { key: "student_name", label: "Student Name", type: "text", required: true },
  { key: "reg_no", label: "Registration Number", type: "text", required: true },
  { key: "dept", label: "Department", type: "text", required: true },
  { key: "college_name", label: "College Name", type: "text", required: true },
  { key: "start_date", label: "Commencement Date", type: "date", required: true },
  { key: "duration", label: "Duration", type: "text", required: true },
];

/**
 * Create Softmusk's offer letter template and setup if missing. The first time the
 * setup is created, programs still on the auto-made generic "Offer Letter" move to it.
 * Never touches a template or setup the user has edited, unless `reset` is set.
 */
export async function seedSoftmuskOfferLetter(
  institutionId: mongoose.Types.ObjectId,
  userId: mongoose.Types.ObjectId,
  reset = false
) {
  const design = {
    kind: "offer_letter" as const,
    backgroundUrl: BACKGROUND_URL,
    backgroundPublicId: BACKGROUND_ID,
    width: PAGE_W,
    height: PAGE_H,
    elements: softmuskOfferLetterElements(),
  };

  let template = await Template.findOne({ institutionId, name: SOFTMUSK_OFFER_NAME });
  if (!template) {
    template = await Template.create({ institutionId, name: SOFTMUSK_OFFER_NAME, ...design, createdBy: userId });
  } else if (reset) {
    await Template.updateOne({ _id: template._id }, { $set: design });
  }

  const setup = await CertificateSetup.findOne({ institutionId, name: SOFTMUSK_OFFER_NAME });
  if (setup) {
    const linked = setup.templateId && (await Template.exists({ _id: setup.templateId, institutionId }));
    if (!linked || reset) {
      await CertificateSetup.updateOne(
        { _id: setup._id },
        { $set: { templateId: template._id, ...(reset ? { programText: SOFTMUSK_OFFER_INTRO } : {}) } }
      );
    }
    return;
  }

  const created = await CertificateSetup.create({
    institutionId,
    name: SOFTMUSK_OFFER_NAME,
    kind: "offer_letter",
    templateId: template._id,
    programText: SOFTMUSK_OFFER_INTRO,
    variables: OFFER_VARIABLES,
    createdBy: userId,
  });

  // One-time switch: programs using the generic starter offer letter get the official one,
  // and the letter's fields (registration number, department) become required on their forms.
  const starter = await CertificateSetup.find({ institutionId, kind: "offer_letter", name: "Offer Letter" })
    .select("_id")
    .lean();
  if (starter.length) {
    const filter = { institutionId, offerSetupId: { $in: starter.map((s) => s._id) } };
    await Program.updateMany(
      filter,
      { $set: { "formFields.$[f].required": true } },
      { arrayFilters: [{ "f.key": { $in: ["reg_no", "dept"] } }] }
    );
    await Program.updateMany(filter, { $set: { offerSetupId: created._id } });
  }
}

/**
 * Remove the generic "Offer Letter" setup and design the starter kit made, now that Softmusk
 * has its official letter. Anything still in use (a program points at it, or documents were
 * issued with it) is kept.
 */
export async function removeStarterOfferLetter(institutionId: mongoose.Types.ObjectId) {
  const official = await CertificateSetup.exists({ institutionId, name: SOFTMUSK_OFFER_NAME });
  if (!official) return;

  const setups = await CertificateSetup.find({ institutionId, kind: "offer_letter", name: "Offer Letter" })
    .select("_id templateId")
    .lean();
  for (const s of setups) {
    const used =
      (await Program.exists({ institutionId, $or: [{ offerSetupId: s._id }, { certificateSetupId: s._id }] })) ||
      (await Certificate.exists({ institutionId, setupId: s._id })) ||
      (await CertificateBatch.exists({ institutionId, setupId: s._id }));
    if (!used) await CertificateSetup.deleteOne({ _id: s._id, institutionId });
  }

  const templates = await Template.find({ institutionId, kind: "offer_letter", name: "Offer Letter" }).select("_id").lean();
  for (const t of templates) {
    if (!(await CertificateSetup.exists({ institutionId, templateId: t._id }))) {
      await Template.deleteOne({ _id: t._id, institutionId });
    }
  }
}

/** Run the Softmusk offer letter seed for this tenant (once per process, per tenant). */
export async function ensureSoftmuskOfferLetter(
  inst: IInstitution | null | undefined,
  userId: mongoose.Types.ObjectId,
  reset = false
) {
  if (!inst || !isSoftmuskTenant(inst)) return;
  const institutionId = inst._id as mongoose.Types.ObjectId;
  if (reset) {
    await seedSoftmuskOfferLetter(institutionId, userId, true);
    return removeStarterOfferLetter(institutionId);
  }
  return runOnce(`softmusk-offer-letter:${institutionId}`, async () => {
    await seedSoftmuskOfferLetter(institutionId, userId);
    await removeStarterOfferLetter(institutionId);
  });
}
