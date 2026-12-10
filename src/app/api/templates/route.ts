import { runOnce } from "@/lib/once";
import { ensureSoftmuskOfferLetter } from "@/services/softmusk-offer-letter";
import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { CertificateSetup, Template, type DocumentKind } from "@/models";
import { uploadToCloudinary } from "@/services/storage";
import { ApiError, apiError, isValidObjectId, requireSession } from "@/lib/tenant";
import { ensureStarterKit, isSoftmuskTenant } from "@/services/starter-kit";
import { PDFDocument } from "pdf-lib";
import fs from "fs";
import path from "path";
import { CertificateElement } from "@/types/template";

function ensureSoftmuskTemplateAssets() {
  try {
    const publicTemplatesDir = path.join(process.cwd(), "public", "templates");
    if (!fs.existsSync(publicTemplatesDir)) {
      fs.mkdirSync(publicTemplatesDir, { recursive: true });
    }

    const files = [
      { name: "softmusk-internship-clean-bg.png", artifact: "media_1789021553205.png" },
      { name: "softmusk-collaboration-clean-bg.png", artifact: "media_1789021553205.png" },
      { name: "softmusk-workshop-clean-bg.png", artifact: "media_1789021553205.png" },
    ];

    for (const f of files) {
      const dest = path.join(publicTemplatesDir, f.name);
      if (!fs.existsSync(dest)) {
        const artPath = path.join(
          "C:/Users/kiran/.gemini/antigravity-ide/brain/045443dd-afcf-4648-b40d-f2300c0f5d55/.user_uploaded",
          f.artifact
        );
        if (fs.existsSync(artPath)) {
          fs.copyFileSync(artPath, dest);
        }
      }
    }
  } catch (e) {
    console.warn("Could not copy template assets:", e);
  }
}

export function getSoftmuskInternshipElements(): CertificateElement[] {
  return [
    {
      id: "el_student_name",
      type: "variable",
      variableKey: "student_name",
      content: "Mr./ Ms. Rahul Sharma",
      position: { x: 105, y: 280, width: 385, height: 42 },
      style: {
        fontSize: 26,
        fontFamily: "Times-Roman",
        fontWeight: 700,
        textAlign: "center",
        color: "#03046e",
      },
      smartFit: {
        enabled: true,
        maxLines: 1,
        minFontSize: 16,
        wordWrap: false,
      },
    },
    {
      id: "el_para_1",
      type: "text",
      content:
        "A student of <b>{{college_name}}</b> has successfully completed his/her internship\nfrom <blue>{{start_date}}</blue> to <blue>{{end_date}}</blue> at\n<blue>“Softmusk Info Pvt. Ltd Belagavi, Karnataka.”</blue>",
      position: { x: 45, y: 350, width: 505, height: 68 },
      style: {
        fontSize: 12.5,
        fontFamily: "Times-Roman",
        fontWeight: 400,
        textAlign: "center",
        color: "#1e293b",
        lineHeight: 1.55,
      },
      smartFit: {
        enabled: true,
        maxLines: 4,
        minFontSize: 10,
        wordWrap: true,
      },
    },
    {
      id: "el_para_2",
      type: "text",
      content:
        "Was able to successfully participate in and accomplish all the tasks required for\nthe project entitled <b>“{{domain}}”</b> through which\nhe/she was able to showcase his/her great work and team player skills.",
      position: { x: 45, y: 424, width: 505, height: 65 },
      style: {
        fontSize: 12.5,
        fontFamily: "Times-Roman",
        fontWeight: 400,
        textAlign: "center",
        color: "#1e293b",
        lineHeight: 1.55,
      },
      smartFit: {
        enabled: true,
        maxLines: 4,
        minFontSize: 10,
        wordWrap: true,
      },
    },
    {
      id: "el_para_3",
      type: "text",
      content:
        "We at Softmusk Info Pvt. Ltd have thoroughly enjoyed having him/her as an intern\nand we wish him/her all the best in his/her future endeavors.",
      position: { x: 45, y: 494, width: 505, height: 45 },
      style: {
        fontSize: 12.5,
        fontFamily: "Times-Roman",
        fontWeight: 400,
        textAlign: "center",
        color: "#1e293b",
        lineHeight: 1.55,
      },
      smartFit: {
        enabled: true,
        maxLines: 3,
        minFontSize: 10,
        wordWrap: true,
      },
    },
    {
      id: "el_qr_token",
      type: "qr",
      position: { x: 468, y: 535, width: 72, height: 72 },
    },
    {
      id: "el_qr_label",
      type: "text",
      content: "Scan the QR code to verify this certificate",
      position: { x: 430, y: 610, width: 148, height: 20 },
      style: {
        fontSize: 7.5,
        fontFamily: "Helvetica",
        fontWeight: 400,
        textAlign: "center",
        color: "#475569",
      },
      smartFit: {
        enabled: true,
        maxLines: 2,
        minFontSize: 6,
        wordWrap: true,
      },
    },
  ];
}

export function getSoftmuskCollaborationElements(): CertificateElement[] {
  return [
    {
      id: "el_student_name",
      type: "variable",
      variableKey: "student_name",
      content: "Mr./ Ms. Rahul Sharma",
      position: { x: 105, y: 280, width: 385, height: 42 },
      style: {
        fontSize: 26,
        fontFamily: "Times-Roman",
        fontWeight: 700,
        textAlign: "center",
        color: "#03046e",
      },
      smartFit: {
        enabled: true,
        maxLines: 1,
        minFontSize: 16,
        wordWrap: false,
      },
    },
    {
      id: "el_para_1",
      type: "text",
      content:
        "A student of <b>{{college_name}}</b> has successfully completed the joint industry internship program\nfrom <blue>{{start_date}}</blue> to <blue>{{end_date}}</blue> in collaboration with\n<blue>“Softmusk Info Pvt. Ltd Belagavi, Karnataka.”</blue>",
      position: { x: 45, y: 350, width: 505, height: 68 },
      style: {
        fontSize: 12.5,
        fontFamily: "Times-Roman",
        fontWeight: 400,
        textAlign: "center",
        color: "#1e293b",
        lineHeight: 1.55,
      },
      smartFit: {
        enabled: true,
        maxLines: 4,
        minFontSize: 10,
        wordWrap: true,
      },
    },
    {
      id: "el_para_2",
      type: "text",
      content:
        "Was able to successfully participate in and accomplish all the tasks required for the\ncollaborative project entitled <b>“{{domain}}”</b> through which\nhe/she showcased exemplary technical capability and team leadership.",
      position: { x: 45, y: 424, width: 505, height: 65 },
      style: {
        fontSize: 12.5,
        fontFamily: "Times-Roman",
        fontWeight: 400,
        textAlign: "center",
        color: "#1e293b",
        lineHeight: 1.55,
      },
      smartFit: {
        enabled: true,
        maxLines: 4,
        minFontSize: 10,
        wordWrap: true,
      },
    },
    {
      id: "el_para_3",
      type: "text",
      content:
        "We at Softmusk Info Pvt. Ltd have thoroughly enjoyed collaborating with the\nstudent and wish him/her all the best in his/her future endeavors.",
      position: { x: 45, y: 494, width: 505, height: 45 },
      style: {
        fontSize: 12.5,
        fontFamily: "Times-Roman",
        fontWeight: 400,
        textAlign: "center",
        color: "#1e293b",
        lineHeight: 1.55,
      },
      smartFit: {
        enabled: true,
        maxLines: 3,
        minFontSize: 10,
        wordWrap: true,
      },
    },
    {
      id: "el_qr_token",
      type: "qr",
      position: { x: 468, y: 535, width: 72, height: 72 },
    },
    {
      id: "el_qr_label",
      type: "text",
      content: "Scan the QR code to verify this certificate",
      position: { x: 430, y: 610, width: 148, height: 20 },
      style: {
        fontSize: 7.5,
        fontFamily: "Helvetica",
        fontWeight: 400,
        textAlign: "center",
        color: "#475569",
      },
      smartFit: {
        enabled: true,
        maxLines: 2,
        minFontSize: 6,
        wordWrap: true,
      },
    },
  ];
}

export function getSoftmuskWorkshopElements(): CertificateElement[] {
  return [
    {
      id: "el_student_name",
      type: "variable",
      variableKey: "student_name",
      content: "Mr./ Ms. Rahul Sharma",
      position: { x: 105, y: 280, width: 385, height: 42 },
      style: {
        fontSize: 26,
        fontFamily: "Times-Roman",
        fontWeight: 700,
        textAlign: "center",
        color: "#03046e",
      },
      smartFit: {
        enabled: true,
        maxLines: 1,
        minFontSize: 16,
        wordWrap: false,
      },
    },
    {
      id: "el_para_1",
      type: "text",
      content:
        "A student of <b>{{college_name}}</b> has successfully completed the skill development workshop\non <blue>{{start_date}}</blue> conducted by\n<blue>“Softmusk Info Pvt. Ltd Belagavi, Karnataka.”</blue>",
      position: { x: 45, y: 350, width: 505, height: 68 },
      style: {
        fontSize: 12.5,
        fontFamily: "Times-Roman",
        fontWeight: 400,
        textAlign: "center",
        color: "#1e293b",
        lineHeight: 1.55,
      },
      smartFit: {
        enabled: true,
        maxLines: 4,
        minFontSize: 10,
        wordWrap: true,
      },
    },
    {
      id: "el_para_2",
      type: "text",
      content:
        "Was able to actively engage and master practical concepts in the domain of\n<b>“{{domain}}”</b> showcasing\nexceptional learning capability and dedication to practical excellence.",
      position: { x: 45, y: 424, width: 505, height: 65 },
      style: {
        fontSize: 12.5,
        fontFamily: "Times-Roman",
        fontWeight: 400,
        textAlign: "center",
        color: "#1e293b",
        lineHeight: 1.55,
      },
      smartFit: {
        enabled: true,
        maxLines: 4,
        minFontSize: 10,
        wordWrap: true,
      },
    },
    {
      id: "el_para_3",
      type: "text",
      content:
        "We at Softmusk Info Pvt. Ltd congratulate the student on this accomplishment\nand wish him/her immense success in all future technical pursuits.",
      position: { x: 45, y: 494, width: 505, height: 45 },
      style: {
        fontSize: 12.5,
        fontFamily: "Times-Roman",
        fontWeight: 400,
        textAlign: "center",
        color: "#1e293b",
        lineHeight: 1.55,
      },
      smartFit: {
        enabled: true,
        maxLines: 3,
        minFontSize: 10,
        wordWrap: true,
      },
    },
    {
      id: "el_qr_token",
      type: "qr",
      position: { x: 468, y: 535, width: 72, height: 72 },
    },
    {
      id: "el_qr_label",
      type: "text",
      content: "Scan the QR code to verify this certificate",
      position: { x: 430, y: 610, width: 148, height: 20 },
      style: {
        fontSize: 7.5,
        fontFamily: "Helvetica",
        fontWeight: 400,
        textAlign: "center",
        color: "#475569",
      },
      smartFit: {
        enabled: true,
        maxLines: 2,
        minFontSize: 6,
        wordWrap: true,
      },
    },
  ];
}

export function getSoftmuskDefaultElements() {
  return getSoftmuskInternshipElements();
}

export const OFFICIAL_TEMPLATES_CONFIG = [
  {
    name: "Softmusk Internship Certificate (Official)",
    backgroundUrl:
      "https://res.cloudinary.com/dhbrorn46/image/upload/v1789030082/official_templates/softmusk_internship_clean_bg.png",
    localFallbackUrl: "/templates/softmusk-internship-clean-bg.png",
    backgroundPublicId: "official_templates/softmusk_internship_clean_bg",
    width: 595.28,
    height: 841.89,
    getElements: getSoftmuskInternshipElements,
  },
  {
    name: "Softmusk College Internship Collaboration",
    backgroundUrl:
      "https://res.cloudinary.com/dhbrorn46/image/upload/v1789030084/official_templates/softmusk_collaboration_clean_bg.png",
    localFallbackUrl: "/templates/softmusk-collaboration-clean-bg.png",
    backgroundPublicId: "official_templates/softmusk_collaboration_clean_bg",
    width: 595.28,
    height: 841.89,
    getElements: getSoftmuskCollaborationElements,
  },
  {
    name: "Softmusk Technical Workshop Certificate",
    backgroundUrl:
      "https://res.cloudinary.com/dhbrorn46/image/upload/v1789030086/official_templates/softmusk_workshop_clean_bg.png",
    localFallbackUrl: "/templates/softmusk-workshop-clean-bg.png",
    backgroundPublicId: "official_templates/softmusk_workshop_clean_bg",
    width: 595.28,
    height: 841.89,
    getElements: getSoftmuskWorkshopElements,
  },
];

const MAX_TEMPLATE_UPLOAD = 15 * 1024 * 1024;

function parseKind(value: unknown): DocumentKind {
  return value === "offer_letter" ? "offer_letter" : "certificate";
}

function parseDimension(value: unknown): number | undefined {
  const n = Number(value);
  return Number.isFinite(n) && n >= 50 && n <= 20000 ? n : undefined;
}

function parseElements(raw: unknown): CertificateElement[] {
  if (!raw) return [];
  const parsed = typeof raw === "string" ? JSON.parse(raw) : raw;
  if (!Array.isArray(parsed)) throw new ApiError(400, "Template elements must be a list");
  for (const el of parsed as Array<Record<string, unknown>>) {
    // The renderer reads el.position.{x,y,width,height}; a malformed element would
    // otherwise save fine and then make every issue from this design fail with a 500.
    const pos = el?.position as Record<string, unknown> | undefined;
    if (!pos || !["x", "y", "width", "height"].every((k) => Number.isFinite(Number(pos[k])))) {
      throw new ApiError(400, "Every template element needs a position (x, y, width, height)");
    }
    // Image elements are fetched server-side when rendering: only allow our own sources.
    if (el.cloudinaryUrl !== undefined && el.cloudinaryUrl !== null && el.cloudinaryUrl !== "") {
      if (typeof el.cloudinaryUrl !== "string" || !isAllowedBackground(el.cloudinaryUrl)) {
        throw new ApiError(400, "Template images must be uploaded to this workspace");
      }
    }
  }
  return parsed as CertificateElement[];
}

/** Background URLs must be our own uploads, bundled files or inline images. */
function isAllowedBackground(url: string) {
  return (
    (url.startsWith("/") && !url.startsWith("//") && !url.includes("..") && !url.includes("\\")) ||
    url.startsWith("data:image/") ||
    url.startsWith("https://res.cloudinary.com/")
  );
}

/**
 * The editor sends rendered previews as data URLs. Store them as real files so
 * template documents stay small and load fast everywhere.
 */
async function persistBackground(url: string, institutionId: mongoose.Types.ObjectId): Promise<string> {
  const match = /^data:(image\/(?:png|jpe?g|webp));base64,(.+)$/i.exec(url);
  if (!match) return url;
  const buffer = Buffer.from(match[2], "base64");
  if (buffer.length > MAX_TEMPLATE_UPLOAD) throw new ApiError(413, "Background image must be under 15 MB");
  const uploaded = await uploadToCloudinary(buffer, {
    folder: `institutions/${institutionId}/templates`,
    resourceType: "image",
  });
  return uploaded.url;
}

export async function POST(req: Request) {
  try {
    const session = await requireSession(req, { roles: ["super_admin", "admin", "staff"] });
    const institutionId = session.institutionId;

    const formData = await req.formData();
    const file = formData.get("file") as File | null;
    const name = String(formData.get("name") || "").trim();
    const previewUrl = (formData.get("previewUrl") as string | null) || "";
    const widthParam = parseDimension(formData.get("width"));
    const heightParam = parseDimension(formData.get("height"));
    const kind = parseKind(formData.get("kind"));

    if (!name) throw new ApiError(400, "Template title is required");
    if (previewUrl && !isAllowedBackground(previewUrl)) {
      throw new ApiError(400, "Background image must be uploaded to this workspace");
    }

    let backgroundUrl = previewUrl;
    let backgroundPublicId = `tmpl_${Date.now()}`;
    let templateWidth = widthParam || (kind === "offer_letter" ? 595.28 : 841.89);
    let templateHeight = heightParam || (kind === "offer_letter" ? 841.89 : 595.28);

    if (file && file.size > 0) {
      if (file.size > MAX_TEMPLATE_UPLOAD) throw new ApiError(413, "Background file must be under 15 MB");
      const buffer = Buffer.from(await file.arrayBuffer());
      const isPdf = file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf");
      const isImage = /^image\/(png|jpe?g|webp)$/.test(file.type) || /\.(png|jpe?g|webp)$/i.test(file.name);
      if (!isPdf && !isImage) throw new ApiError(400, "Upload a PNG, JPG, WEBP or PDF background");

      if (isPdf) {
        try {
          const pdfDoc = await PDFDocument.load(buffer);
          const size = pdfDoc.getPage(0).getSize();
          templateWidth = widthParam || size.width;
          templateHeight = heightParam || size.height;
        } catch (e) {
          console.warn("Could not parse PDF dimensions:", e);
        }
      }

      const uploadResult = await uploadToCloudinary(buffer, {
        folder: `institutions/${institutionId}/templates`,
        resourceType: isPdf ? "raw" : "image",
      });
      backgroundPublicId = uploadResult.storageKey;
      // For PDFs the editor sends a rasterised preview; prefer it so the canvas can draw it.
      backgroundUrl = isPdf ? previewUrl || uploadResult.url : uploadResult.url;
    }

    if (!backgroundUrl) throw new ApiError(400, "Background template file or preview image is required");
    backgroundUrl = await persistBackground(backgroundUrl, institutionId);

    const template = await Template.create({
      institutionId,
      name,
      kind,
      backgroundUrl,
      backgroundPublicId,
      width: templateWidth,
      height: templateHeight,
      elements: parseElements(formData.get("elements")),
      createdBy: session.userId,
    });

    return NextResponse.json({ success: true, template });
  } catch (err: unknown) {
    return apiError(err, "Template creation error");
  }
}

export async function PUT(req: Request) {
  try {
    const session = await requireSession(req, { roles: ["super_admin", "admin", "staff"] });
    const body = await req.json();
    const { id } = body;
    if (!isValidObjectId(id)) throw new ApiError(400, "Template ID is required");

    const updateData: Record<string, unknown> = {};
    if (typeof body.name === "string" && body.name.trim()) updateData.name = body.name.trim();
    if (body.elements !== undefined) updateData.elements = parseElements(body.elements);
    const width = parseDimension(body.width);
    const height = parseDimension(body.height);
    if (width) updateData.width = width;
    if (height) updateData.height = height;
    if (body.kind !== undefined) updateData.kind = parseKind(body.kind);
    if (typeof body.backgroundUrl === "string" && body.backgroundUrl) {
      if (!isAllowedBackground(body.backgroundUrl)) {
        throw new ApiError(400, "Background image must be uploaded to this workspace");
      }
      updateData.backgroundUrl = await persistBackground(body.backgroundUrl, session.institutionId);
    }

    const template = await Template.findOneAndUpdate(
      { _id: id, institutionId: session.institutionId },
      { $set: updateData },
      { new: true }
    );
    if (!template) throw new ApiError(404, "Template not found");

    return NextResponse.json({ success: true, template });
  } catch (err: unknown) {
    return apiError(err, "Template update error");
  }
}

export async function GET(req: Request) {
  try {
    const session = await requireSession(req);
    const institutionId = session.institutionId;
    const { searchParams } = new URL(req.url);
    const reset = searchParams.get("reset") === "true";

    if (isSoftmuskTenant(session.institution)) {
      // The seed is several DB round trips; it only needs to run now and then, not on every list.
      if (reset) await seedSoftmuskOfficialTemplates(institutionId, session.userId, true);
      else await runOnce(`softmusk-templates:${institutionId}`, () => seedSoftmuskOfficialTemplates(institutionId, session.userId, false));
    }
    await ensureStarterKit(session.institution, session.userId);
    await ensureSoftmuskOfferLetter(session.institution, session.userId, reset);

    const kindParam = searchParams.get("kind");
    const filter: Record<string, unknown> = { institutionId };
    if (kindParam === "offer_letter") filter.kind = "offer_letter";
    else if (kindParam === "certificate") filter.kind = { $ne: "offer_letter" };

    const templates = await Template.find(filter).sort({ createdAt: -1 });
    return NextResponse.json({ success: true, templates });
  } catch (err: unknown) {
    return apiError(err, "Fetch templates error");
  }
}

async function seedSoftmuskOfficialTemplates(
  institutionId: mongoose.Types.ObjectId,
  userId: mongoose.Types.ObjectId,
  reset: boolean
) {
  ensureSoftmuskTemplateAssets();

  // Clean up any stale template that had temporary junk test content
  await Template.deleteMany({
    institutionId,
    "elements.content": { $regex: /bhbbiiiiuuiioioij/ },
  });

  for (const official of OFFICIAL_TEMPLATES_CONFIG) {
    const existing = await Template.findOne({
      institutionId,
      $or: [
        { name: official.name },
        ...(official.name.includes("Internship Certificate")
          ? [{ name: "Softmusk Internship Certificate (Portrait A4)" }]
          : []),
      ],
    });

    if (!existing) {
      await Template.create({
        institutionId,
        name: official.name,
        kind: "certificate",
        backgroundUrl: official.backgroundUrl,
        backgroundPublicId: official.backgroundPublicId,
        width: official.width,
        height: official.height,
        elements: official.getElements(),
        createdBy: userId,
      });
    } else if (reset) {
      await Template.updateOne(
        { _id: existing._id },
        {
          $set: {
            name: official.name,
            backgroundUrl: official.backgroundUrl,
            backgroundPublicId: official.backgroundPublicId,
            width: official.width,
            height: official.height,
            elements: official.getElements(),
          },
        }
      );
    } else {
      const els = (existing.elements || []) as Array<Record<string, unknown>>;
      const hasOldLabel = els.some((e) => e.id === "el_certify_label");
      const hasOldBg =
        existing.backgroundUrl?.includes("softmusk-template.png") ||
        existing.backgroundUrl?.includes("media_1788889318565");
      // Only migrate genuinely legacy layouts. User edits must never be overwritten on load.
      if (hasOldLabel || hasOldBg) {
        await Template.updateOne(
          { _id: existing._id },
          {
            $set: {
              name: official.name,
              backgroundUrl: official.backgroundUrl,
              backgroundPublicId: official.backgroundPublicId,
              elements: official.getElements(),
            },
          }
        );
      }
    }
  }
}

export async function DELETE(req: Request) {
  try {
    const session = await requireSession(req, { roles: ["super_admin", "admin"] }); // deleting is admin-only, like applications/programs/assets
    const id = new URL(req.url).searchParams.get("id");
    if (!isValidObjectId(id)) throw new ApiError(400, "Template ID is required");

    const inUse = await CertificateSetup.countDocuments({ institutionId: session.institutionId, templateId: id });
    if (inUse > 0) {
      throw new ApiError(
        409,
        `This design is used by ${inUse} document setup${inUse === 1 ? "" : "s"}. Switch them to another design first.`
      );
    }

    const result = await Template.deleteOne({ _id: id, institutionId: session.institutionId });
    if (result.deletedCount === 0) throw new ApiError(404, "Template not found");
    return NextResponse.json({ success: true });
  } catch (err: unknown) {
    return apiError(err, "Delete template error");
  }
}
