import fs from "fs";
import path from "path";
import mongoose from "mongoose";
import sharp from "sharp";
import {
  CertificateSetup,
  Institution,
  Program,
  Template,
  type IFormField,
  type IInstitution,
} from "@/models";
import { uploadToCloudinary } from "@/services/storage";
import { DEFAULT_ACCENT, DEFAULT_PRIMARY, publicBranding, slugify } from "@/lib/tenant";
import type { CertificateElement } from "@/types/template";

/** Name of Softmusk's official offer letter template and setup (see softmusk-offer-letter.ts). */
export const SOFTMUSK_OFFER_NAME = "Softmusk Internship Offer Letter";

/** The original tenant keeps its hand-made official designs. */
export function isSoftmuskTenant(inst: IInstitution | null | undefined) {
  if (!inst) return false;
  return inst.code === "SM" || /softmusk/i.test(inst.name || "");
}

const A4_SHORT = 595.28;
const A4_LONG = 841.89;
const PX = 2; // background pixels per point

function hex(color: string | undefined, fallback: string) {
  return /^#[0-9a-f]{6}$/i.test(color || "") ? (color as string) : fallback;
}

function initials(inst: IInstitution) {
  const words = String(inst.name || inst.code || "")
    .replace(/[^a-zA-Z0-9 ]/g, " ")
    .split(/\s+/)
    .filter(Boolean)
    .filter((w) => !/^(pvt|ltd|private|limited|the|of|and|llp|inc)$/i.test(w));
  const letters = words.slice(0, 2).map((w) => w[0]).join("");
  return (letters || inst.code || "IN").toUpperCase().slice(0, 3);
}

async function loadLogo(logoUrl: string): Promise<Buffer | null> {
  if (!logoUrl) return null;
  try {
    if (logoUrl.startsWith("/")) {
      const file = path.join(process.cwd(), "public", logoUrl.replace(/^\//, ""));
      return fs.existsSync(file) ? fs.readFileSync(file) : null;
    }
    if (logoUrl.startsWith("data:image/")) {
      return Buffer.from(logoUrl.split(",")[1] || "", "base64");
    }
    if (/^https:\/\//.test(logoUrl)) {
      const res = await fetch(logoUrl, { signal: AbortSignal.timeout(8000) });
      if (!res.ok) return null;
      return Buffer.from(await res.arrayBuffer());
    }
  } catch (e) {
    console.warn("Starter kit: could not load logo", e);
  }
  return null;
}

async function placeLogo(logo: Buffer, maxW: number, maxH: number) {
  const resized = await sharp(logo)
    .resize({ width: maxW, height: maxH, fit: "inside", withoutEnlargement: false })
    .png()
    .toBuffer({ resolveWithObject: true });
  return { buffer: resized.data, width: resized.info.width, height: resized.info.height };
}

function certificateSvg(primary: string, accent: string, hasLogo: boolean) {
  const W = Math.round(A4_LONG * PX);
  const H = Math.round(A4_SHORT * PX);
  const cx = W / 2;
  const emblem = hasLogo
    ? ""
    : `<circle cx="${cx}" cy="${63 * PX}" r="${23 * PX}" fill="url(#g)"/>
       <circle cx="${cx}" cy="${63 * PX}" r="${26 * PX}" fill="none" stroke="${accent}" stroke-opacity="0.45" stroke-width="2"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
  <defs>
    <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="${primary}"/><stop offset="1" stop-color="${accent}"/>
    </linearGradient>
    <linearGradient id="rule" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0" stop-color="${accent}" stop-opacity="0"/>
      <stop offset="0.5" stop-color="${primary}"/>
      <stop offset="1" stop-color="${accent}" stop-opacity="0"/>
    </linearGradient>
    <radialGradient id="glow" cx="0.5" cy="0.42" r="0.62">
      <stop offset="0" stop-color="${accent}" stop-opacity="0.08"/>
      <stop offset="1" stop-color="${accent}" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="${W}" height="${H}" fill="#FFFFFF"/>
  <rect width="${W}" height="${H}" fill="url(#glow)"/>
  <path d="M0 0 H${460} C${330} ${50} ${140} ${190} 0 ${420} Z" fill="url(#g)"/>
  <path d="M0 0 H${300} C${210} ${36} ${90} ${120} 0 ${270} Z" fill="#FFFFFF" fill-opacity="0.18"/>
  <path d="M${W} ${H} H${W - 460} C${W - 330} ${H - 50} ${W - 140} ${H - 190} ${W} ${H - 420} Z" fill="url(#g)"/>
  <path d="M${W} ${H} H${W - 300} C${W - 210} ${H - 36} ${W - 90} ${H - 120} ${W} ${H - 270} Z" fill="#FFFFFF" fill-opacity="0.18"/>
  <rect x="${28 * PX}" y="${28 * PX}" width="${W - 56 * PX}" height="${H - 56 * PX}" rx="10" fill="none" stroke="${primary}" stroke-width="3"/>
  <rect x="${35 * PX}" y="${35 * PX}" width="${W - 70 * PX}" height="${H - 70 * PX}" rx="6" fill="none" stroke="${accent}" stroke-opacity="0.55" stroke-width="1.5"/>
  ${emblem}
  <rect x="${cx - 160 * PX}" y="${268 * PX}" width="${320 * PX}" height="2" fill="url(#rule)"/>
  <rect x="${115 * PX}" y="${462 * PX}" width="${150 * PX}" height="1.5" fill="#94A3B8"/>
  <rect x="${577 * PX}" y="${462 * PX}" width="${150 * PX}" height="1.5" fill="#94A3B8"/>
</svg>`;
}

function offerLetterSvg(primary: string, accent: string, hasLogo: boolean) {
  const W = Math.round(A4_SHORT * PX);
  const H = Math.round(A4_LONG * PX);
  const emblem = hasLogo
    ? ""
    : `<rect x="${48 * PX}" y="${32 * PX}" width="${46 * PX}" height="${46 * PX}" rx="${12 * PX}" fill="url(#g)"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
  <defs>
    <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="${primary}"/><stop offset="1" stop-color="${accent}"/>
    </linearGradient>
    <linearGradient id="bar" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0" stop-color="${primary}"/><stop offset="1" stop-color="${accent}"/>
    </linearGradient>
  </defs>
  <rect width="${W}" height="${H}" fill="#FFFFFF"/>
  <rect width="${W}" height="${7 * PX}" fill="url(#bar)"/>
  <circle cx="${W + 40}" cy="${H - 300}" r="${210 * PX}" fill="${accent}" fill-opacity="0.045"/>
  <circle cx="${-60}" cy="${380}" r="${120 * PX}" fill="${primary}" fill-opacity="0.03"/>
  ${emblem}
  <rect x="${48 * PX}" y="${104 * PX}" width="${W - 96 * PX}" height="2" fill="#E2E8F0"/>
  <rect x="${48 * PX}" y="${103 * PX}" width="${90 * PX}" height="${2 * PX}" fill="url(#bar)"/>
  <rect x="${48 * PX}" y="${788 * PX}" width="${W - 96 * PX}" height="1.5" fill="#E2E8F0"/>
  <rect y="${H - 5 * PX}" width="${W}" height="${5 * PX}" fill="url(#bar)"/>
</svg>`;
}

async function renderBackground(
  kind: "certificate" | "offer_letter",
  inst: IInstitution
): Promise<{ png: Buffer; hasLogo: boolean }> {
  const brand = publicBranding(inst);
  const primary = hex(brand.primaryColor, DEFAULT_PRIMARY);
  const accent = hex(brand.accentColor, DEFAULT_ACCENT);
  const logo = await loadLogo(brand.logoUrl);

  let placed: { buffer: Buffer; width: number; height: number } | null = null;
  if (logo) {
    try {
      placed = kind === "certificate" ? await placeLogo(logo, 200 * PX, 50 * PX) : await placeLogo(logo, 150 * PX, 52 * PX);
    } catch (e) {
      console.warn("Starter kit: logo unreadable", e);
    }
  }

  const svg = kind === "certificate" ? certificateSvg(primary, accent, !!placed) : offerLetterSvg(primary, accent, !!placed);
  let img = sharp(Buffer.from(svg));
  if (placed) {
    const W = Math.round((kind === "certificate" ? A4_LONG : A4_SHORT) * PX);
    const left = kind === "certificate" ? Math.round((W - placed.width) / 2) : 48 * PX;
    const top = kind === "certificate" ? Math.round(40 * PX + (50 * PX - placed.height) / 2) : Math.round(30 * PX + (52 * PX - placed.height) / 2);
    img = img.composite([{ input: placed.buffer, left, top }]);
  }
  return { png: await img.png({ compressionLevel: 9 }).toBuffer(), hasLogo: !!placed };
}

const text = (
  id: string,
  content: string,
  pos: { x: number; y: number; width: number; height: number },
  style: Partial<CertificateElement["style"]> & { fontSize: number },
  fit: { maxLines?: number; minFontSize?: number; wordWrap?: boolean } = {}
): CertificateElement =>
  ({
    id,
    type: "text",
    content,
    position: pos,
    style: {
      fontFamily: "Helvetica",
      fontWeight: 400,
      textAlign: "center",
      color: "#334155",
      ...style,
    },
    smartFit: {
      enabled: true,
      maxLines: fit.maxLines ?? 1,
      minFontSize: fit.minFontSize ?? Math.max(7, Math.round(style.fontSize * 0.7)),
      wordWrap: fit.wordWrap ?? false,
    },
  }) as CertificateElement;

export function starterCertificateElements(inst: IInstitution, hasLogo: boolean): CertificateElement[] {
  const brand = publicBranding(inst);
  const primary = hex(brand.primaryColor, DEFAULT_PRIMARY);
  const els: CertificateElement[] = [];
  if (!hasLogo) {
    els.push(
      text("el_monogram", initials(inst), { x: 380.9, y: 52, width: 80, height: 22 }, {
        fontFamily: "Helvetica",
        fontSize: 15,
        fontWeight: 700,
        color: "#FFFFFF",
      })
    );
  }
  els.push(
    text("el_institution", brand.name, { x: 120.9, y: 98, width: 600, height: 20 }, {
      fontSize: 12.5,
      fontWeight: 700,
      color: primary,
    }),
    text("el_title", "Certificate of Completion", { x: 70.9, y: 124, width: 700, height: 42 }, {
      fontFamily: "Playfair Display",
      fontSize: 31,
      fontWeight: 700,
      color: "#0F172A",
    }),
    text("el_certify_line", "This is to certify that", { x: 220.9, y: 180, width: 400, height: 20 }, {
      fontFamily: "Times-Roman",
      fontSize: 13,
      fontStyle: "italic",
      color: "#64748B",
    }),
    {
      id: "el_student_name",
      type: "variable",
      variableKey: "student_name",
      content: "Rahul Sharma",
      position: { x: 120.9, y: 208, width: 600, height: 54 },
      style: { fontFamily: "Playfair Display", fontSize: 34, fontWeight: 700, textAlign: "center", color: primary },
      smartFit: { enabled: true, maxLines: 1, minFontSize: 18, wordWrap: false },
    } as CertificateElement,
    {
      id: "el_program_text",
      type: "variable",
      variableKey: "program_text",
      content: "",
      position: { x: 120.9, y: 282, width: 600, height: 96 },
      style: { fontFamily: "Times-Roman", fontSize: 13.5, fontWeight: 400, textAlign: "center", color: "#334155", lineHeight: 1.55 },
      smartFit: { enabled: true, maxLines: 4, minFontSize: 9, wordWrap: true },
    } as CertificateElement,
    text("el_issue_date", "{{issue_date}}", { x: 115, y: 440, width: 150, height: 18 }, {
      fontSize: 11.5,
      fontWeight: 700,
      color: "#0F172A",
    }),
    text("el_issue_label", "Date of Issue", { x: 115, y: 467, width: 150, height: 14 }, { fontSize: 9, color: "#64748B" }),
    text("el_sign_label", "Authorized Signatory", { x: 577, y: 467, width: 150, height: 14 }, { fontSize: 9, color: "#64748B" }),
    text("el_sign_org", "{{institution_name}}", { x: 557, y: 481, width: 190, height: 13 }, {
      fontSize: 8,
      fontWeight: 700,
      color: "#475569",
    }),
    { id: "el_qr_token", type: "qr", position: { x: 385, y: 408, width: 72, height: 72 } } as CertificateElement,
    text("el_cert_no", "No. {{certificate_number}}", { x: 320.9, y: 484, width: 200, height: 12 }, {
      fontSize: 8,
      fontWeight: 700,
      color: "#475569",
    }),
    text("el_qr_label", "Scan the QR code to verify", { x: 320.9, y: 497, width: 200, height: 11 }, {
      fontSize: 7,
      color: "#94A3B8",
    })
  );
  return els;
}

export function starterOfferLetterElements(inst: IInstitution, hasLogo: boolean): CertificateElement[] {
  const brand = publicBranding(inst);
  const primary = hex(brand.primaryColor, DEFAULT_PRIMARY);
  const contact = [brand.website, brand.email, brand.phone].filter(Boolean).join("  |  ");
  const contactBlock = [contact, brand.address].filter(Boolean).join("\n");
  const els: CertificateElement[] = [];
  if (!hasLogo) {
    els.push(
      text("el_monogram", initials(inst), { x: 48, y: 44, width: 46, height: 22 }, {
        fontSize: 14,
        fontWeight: 700,
        color: "#FFFFFF",
      })
    );
  }
  els.push(
    text("el_institution", brand.name, { x: 210, y: 34, width: 337, height: 24 }, {
      fontSize: 16,
      fontWeight: 700,
      textAlign: "right",
      color: primary,
    }),
    text("el_contact", contactBlock || brand.tagline || " ", { x: 210, y: 60, width: 337, height: 32 }, {
      fontSize: 8.5,
      textAlign: "right",
      color: "#64748B",
      lineHeight: 1.45,
    }, { maxLines: 2, wordWrap: true }),
    text("el_title", "OFFER LETTER", { x: 48, y: 126, width: 499, height: 30 }, {
      fontFamily: "Playfair Display",
      fontSize: 20,
      fontWeight: 700,
      color: "#0F172A",
    }),
    text("el_ref", "Ref. No: <b>{{certificate_number}}</b>", { x: 48, y: 168, width: 260, height: 16 }, {
      fontSize: 10,
      textAlign: "left",
      color: "#334155",
    }),
    text("el_date", "Date: <b>{{issue_date}}</b>", { x: 300, y: 168, width: 247, height: 16 }, {
      fontSize: 10,
      textAlign: "right",
      color: "#334155",
    }),
    text("el_to", "To,\n<b>{{student_name}}</b>\n{{college_name}}", { x: 48, y: 200, width: 330, height: 58 }, {
      fontFamily: "Times-Roman",
      fontSize: 11.5,
      textAlign: "left",
      color: "#1E293B",
      lineHeight: 1.45,
    }, { maxLines: 3, wordWrap: true }),
    text("el_subject", "<b>Subject:</b> Offer for {{program_name}}", { x: 48, y: 270, width: 499, height: 18 }, {
      fontFamily: "Times-Roman",
      fontSize: 11.5,
      textAlign: "left",
      color: "#1E293B",
    }),
    {
      id: "el_program_text",
      type: "variable",
      variableKey: "program_text",
      content: "",
      position: { x: 48, y: 300, width: 499, height: 330 },
      style: { fontFamily: "Times-Roman", fontSize: 11.5, fontWeight: 400, textAlign: "left", color: "#1E293B", lineHeight: 1.6 },
      smartFit: { enabled: true, maxLines: 24, minFontSize: 9, wordWrap: true },
    } as CertificateElement,
    text("el_sign", "For <b>{{institution_name}}</b>\n\n\n<b>Authorized Signatory</b>", { x: 48, y: 650, width: 280, height: 78 }, {
      fontFamily: "Times-Roman",
      fontSize: 11,
      textAlign: "left",
      color: "#1E293B",
      lineHeight: 1.5,
    }, { maxLines: 4, wordWrap: true }),
    { id: "el_qr_token", type: "qr", position: { x: 475, y: 648, width: 72, height: 72 } } as CertificateElement,
    text("el_qr_label", "Scan to verify authenticity", { x: 445, y: 723, width: 132, height: 11 }, {
      fontSize: 7,
      color: "#94A3B8",
    }),
    text("el_footer", "{{institution_name}}  |  {{certificate_number}}", { x: 48, y: 798, width: 499, height: 12 }, {
      fontSize: 7.5,
      color: "#94A3B8",
    })
  );
  return els;
}

export const STARTER_OFFER_TEXT =
  "Dear {{student_name}},\n\n" +
  "We are pleased to offer you a place in the <b>{{program_name}}</b> at <b>{{institution_name}}</b>. " +
  "Your program begins on <b>{{start_date}}</b> and runs for <b>{{duration}}</b>.\n\n" +
  "During this period you will work alongside our team, receive guided mentorship and build practical, " +
  "industry-ready skills. On successful completion you will receive a verified certificate from {{institution_name}}.\n\n" +
  "Please carry a copy of this letter and a valid photo ID on your first day. We look forward to welcoming you.\n\n" +
  "Warm regards,";

export const STARTER_CERTIFICATE_TEXT =
  "has successfully completed the <b>{{program_name}}</b> at <b>{{institution_name}}</b>\n" +
  "from <b>{{start_date}}</b> to <b>{{end_date}}</b>, demonstrating dedication, skill and a commitment to excellence.";

export const DEFAULT_FORM_FIELDS: IFormField[] = [
  { key: "student_name", label: "Full name", type: "text", required: true, placeholder: "As it should appear on documents" },
  { key: "email", label: "Email address", type: "email", required: true, placeholder: "you@example.com" },
  { key: "phone", label: "Phone number", type: "phone", required: true, placeholder: "+91 98765 43210" },
  { key: "college_name", label: "College / University", type: "text", required: true },
  { key: "dept", label: "Department / Branch", type: "text", required: false },
  { key: "reg_no", label: "Registration / USN number", type: "text", required: false },
  { key: "start_date", label: "Preferred start date", type: "date", required: true },
];

const SETUP_VARIABLES = [
  { key: "student_name", label: "Student Name", type: "text", required: true },
  { key: "college_name", label: "College Name", type: "text", required: false },
  { key: "program_name", label: "Program", type: "text", required: true },
  { key: "start_date", label: "Start Date", type: "date", required: true },
  { key: "end_date", label: "End Date", type: "date", required: false },
  { key: "duration", label: "Duration", type: "text", required: false },
];

async function createStarterTemplate(
  inst: IInstitution,
  kind: "certificate" | "offer_letter",
  userId: mongoose.Types.ObjectId
) {
  const { png, hasLogo } = await renderBackground(kind, inst);
  const upload = await uploadToCloudinary(png, {
    folder: `institutions/${inst._id}/templates`,
    filename: `starter-${kind}-${Date.now()}`,
    resourceType: "image",
  });
  const isCert = kind === "certificate";
  return Template.create({
    institutionId: inst._id,
    name: isCert ? "Certificate of Completion" : "Offer Letter",
    kind,
    backgroundUrl: upload.url,
    backgroundPublicId: upload.storageKey,
    width: isCert ? A4_LONG : A4_SHORT,
    height: isCert ? A4_SHORT : A4_LONG,
    elements: isCert ? starterCertificateElements(inst, hasLogo) : starterOfferLetterElements(inst, hasLogo),
    createdBy: userId,
  });
}

/**
 * Give a tenant a working offer letter, a certificate (except Softmusk, which has
 * its own official designs) and a first program with a public form. Runs once.
 */
export async function ensureStarterKit(inst: IInstitution, userId: mongoose.Types.ObjectId) {
  if (!inst || inst.starterKitAt) return;

  // Claim the run so concurrent requests don't seed twice.
  const claimed = await Institution.findOneAndUpdate(
    { _id: inst._id, starterKitAt: { $exists: false } },
    { $set: { starterKitAt: new Date() } },
    { new: true }
  );
  if (!claimed) return;
  inst.starterKitAt = claimed.starterKitAt;

  try {
    // Softmusk has its own official offer letter; use it when it already exists.
    const officialOffer = isSoftmuskTenant(inst)
      ? await CertificateSetup.findOne({ institutionId: inst._id, kind: "offer_letter", name: SOFTMUSK_OFFER_NAME })
      : null;
    const offerSetup =
      officialOffer ||
      (await CertificateSetup.create({
        institutionId: inst._id,
        name: "Offer Letter",
        kind: "offer_letter",
        templateId: (await createStarterTemplate(inst, "offer_letter", userId))._id,
        programText: STARTER_OFFER_TEXT,
        variables: SETUP_VARIABLES,
        createdBy: userId,
      }));

    let certificateSetupId: mongoose.Types.ObjectId | undefined;
    if (isSoftmuskTenant(inst)) {
      const official = await CertificateSetup.findOne({
        institutionId: inst._id,
        kind: { $ne: "offer_letter" },
        name: /Internship Program/i,
      });
      certificateSetupId = official?._id as mongoose.Types.ObjectId | undefined;
    } else {
      const certTemplate = await createStarterTemplate(inst, "certificate", userId);
      const certSetup = await CertificateSetup.create({
        institutionId: inst._id,
        name: "Certificate of Completion",
        kind: "certificate",
        templateId: certTemplate._id,
        programText: STARTER_CERTIFICATE_TEXT,
        variables: SETUP_VARIABLES,
        createdBy: userId,
      });
      certificateSetupId = certSetup._id as mongoose.Types.ObjectId;
    }

    const hasProgram = await Program.exists({ institutionId: inst._id });
    if (!hasProgram) {
      await Program.create({
        institutionId: inst._id,
        name: "Internship Program",
        slug: slugify("internship"),
        type: "internship",
        description: "Hands-on internship with mentorship and a verified certificate on completion.",
        duration: "1 month",
        formFields: DEFAULT_FORM_FIELDS,
        offerSetupId: offerSetup._id,
        certificateSetupId,
        autoOfferLetter: true,
        acceptingApplications: true,
        createdBy: userId,
      });
    }
  } catch (err) {
    // Release the claim so the next visit can retry.
    await Institution.updateOne({ _id: inst._id }, { $unset: { starterKitAt: 1 } });
    inst.starterKitAt = undefined;
    console.error("Starter kit creation failed", err);
  }
}
