import { runOnce } from "@/lib/once";
import { ensureSoftmuskOfferLetter } from "@/services/softmusk-offer-letter";
import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { CertificateSetup, Program, Template, type DocumentKind } from "@/models";
import { ApiError, apiError, isValidObjectId, requireSession } from "@/lib/tenant";
import { ensureStarterKit, isSoftmuskTenant } from "@/services/starter-kit";

type SetupVariable = { key: string; label: string; type: string; required: boolean };

function parseKind(value: unknown): DocumentKind {
  return value === "offer_letter" ? "offer_letter" : "certificate";
}

function cleanVariables(raw: unknown): SetupVariable[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: SetupVariable[] = [];
  for (const v of raw as Array<Record<string, unknown>>) {
    const key = String(v?.key || "")
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9_]+/g, "_")
      .replace(/^_+|_+$/g, "");
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push({
      key,
      label: String(v?.label || key).trim() || key,
      type: String(v?.type || "text"),
      required: v?.required !== false,
    });
  }
  return out;
}

async function assertTemplateInTenant(templateId: unknown, institutionId: mongoose.Types.ObjectId) {
  if (!isValidObjectId(templateId)) throw new ApiError(400, "Choose a design for this setup");
  const exists = await Template.exists({ _id: templateId, institutionId });
  if (!exists) throw new ApiError(400, "Selected design was not found in this workspace");
}

export async function POST(req: Request) {
  try {
    const session = await requireSession(req, { roles: ["super_admin", "admin", "staff"] });
    const body = await req.json();
    const name = String(body.name || "").trim();
    const programText = String(body.programText || "").trim();

    if (!name) throw new ApiError(400, "Setup name is required");
    await assertTemplateInTenant(body.templateId, session.institutionId);

    const setup = await CertificateSetup.create({
      institutionId: session.institutionId,
      name,
      kind: parseKind(body.kind),
      templateId: body.templateId,
      programText: programText || " ",
      variables: cleanVariables(body.variables),
      folderRule: body.folderRule || "/{{year}}/{{program}}",
      createdBy: session.userId,
    });

    return NextResponse.json({ success: true, setup });
  } catch (err: unknown) {
    return apiError(err, "Document setup creation error");
  }
}

export async function PUT(req: Request) {
  try {
    const session = await requireSession(req, { roles: ["super_admin", "admin", "staff"] });
    const body = await req.json();
    if (!isValidObjectId(body.id)) throw new ApiError(400, "Setup ID is required");

    const update: Record<string, unknown> = {};
    if (typeof body.name === "string" && body.name.trim()) update.name = body.name.trim();
    if (typeof body.programText === "string") update.programText = body.programText.trim() || " ";
    if (body.variables !== undefined) update.variables = cleanVariables(body.variables);
    if (body.kind !== undefined) update.kind = parseKind(body.kind);
    if (typeof body.folderRule === "string") update.folderRule = body.folderRule;
    if (body.templateId !== undefined) {
      await assertTemplateInTenant(body.templateId, session.institutionId);
      update.templateId = body.templateId;
    }

    const setup = await CertificateSetup.findOneAndUpdate(
      { _id: body.id, institutionId: session.institutionId },
      { $set: update },
      { new: true }
    );
    if (!setup) throw new ApiError(404, "Setup not found");

    return NextResponse.json({ success: true, setup });
  } catch (err: unknown) {
    return apiError(err, "Update setup error");
  }
}

export async function DELETE(req: Request) {
  try {
    const session = await requireSession(req, { roles: ["super_admin", "admin"] }); // deleting is admin-only, like applications/programs/assets
    const id = new URL(req.url).searchParams.get("id");
    if (!isValidObjectId(id)) throw new ApiError(400, "Setup ID required");

    const usedBy = await Program.countDocuments({
      institutionId: session.institutionId,
      $or: [{ offerSetupId: id }, { certificateSetupId: id }],
    });
    if (usedBy > 0) {
      throw new ApiError(409, `This setup is linked to ${usedBy} program${usedBy === 1 ? "" : "s"}. Unlink it first.`);
    }

    const result = await CertificateSetup.deleteOne({ _id: id, institutionId: session.institutionId });
    if (result.deletedCount === 0) throw new ApiError(404, "Setup not found");
    return NextResponse.json({ success: true });
  } catch (err: unknown) {
    return apiError(err, "Delete setup error");
  }
}

async function seedSoftmuskSetups(institutionId: mongoose.Types.ObjectId, userId: mongoose.Types.ObjectId) {
  const allTemplates = await Template.find({ institutionId }).sort({ createdAt: -1 });

    const DEFAULT_SETUPS_CONFIG = [
      {
        name: "Softmusk Internship Program (Official)",
        templateMatch: "Internship Certificate",
        programText:
          "A student of <b>{{college_name}}</b> has successfully completed his/her internship\nfrom <blue>{{start_date}}</blue> to <blue>{{end_date}}</blue> at\n<blue>“Softmusk Info Pvt. Ltd Belagavi, Karnataka.”</blue>\n\nWas able to successfully participate in and accomplish all the tasks required for\nthe project entitled <b>“{{domain}}”</b> through which\nhe/she was able to showcase his/her great work and team player skills.\n\nWe at Softmusk Info Pvt. Ltd have thoroughly enjoyed having him/her as an intern\nand we wish him/her all the best in his/her future endeavors.",
        variables: [
          { key: "student_name", label: "Student Name", type: "text", required: true },
          { key: "reg_no", label: "Reg No", type: "text", required: false },
          { key: "college_name", label: "College Name", type: "text", required: true },
          { key: "dept", label: "Dept", type: "text", required: false },
          { key: "domain", label: "Domain", type: "text", required: true },
          { key: "start_date", label: "Start Date", type: "date", required: true },
          { key: "end_date", label: "End Date", type: "date", required: true },
        ],
      },
      {
        name: "Softmusk College Internship Collaboration",
        templateMatch: "Collaboration",
        programText:
          "A student of <b>{{college_name}}</b> has successfully completed the joint industry internship program\nfrom <blue>{{start_date}}</blue> to <blue>{{end_date}}</blue> in collaboration with\n<blue>“Softmusk Info Pvt. Ltd Belagavi, Karnataka.”</blue>\n\nWas able to successfully participate in and accomplish all the tasks required for the\ncollaborative project entitled <b>“{{domain}}”</b> through which\nhe/she showcased exemplary technical capability and team leadership.\n\nWe at Softmusk Info Pvt. Ltd have thoroughly enjoyed collaborating with the\nstudent and wish him/her all the best in his/her future endeavors.",
        variables: [
          { key: "student_name", label: "Student Name", type: "text", required: true },
          { key: "reg_no", label: "Reg No", type: "text", required: false },
          { key: "college_name", label: "College Name", type: "text", required: true },
          { key: "dept", label: "Dept", type: "text", required: false },
          { key: "domain", label: "Domain", type: "text", required: true },
          { key: "start_date", label: "Start Date", type: "date", required: true },
          { key: "end_date", label: "End Date", type: "date", required: true },
        ],
      },
      {
        name: "Softmusk Technical Workshop & Training",
        templateMatch: "Workshop",
        programText:
          "A student of <b>{{college_name}}</b> has successfully completed the skill development workshop\non <blue>{{start_date}}</blue> conducted by\n<blue>“Softmusk Info Pvt. Ltd Belagavi, Karnataka.”</blue>\n\nWas able to actively engage and master practical concepts in the domain of\n<b>“{{domain}}”</b> showcasing\nexceptional learning capability and dedication to practical excellence.\n\nWe at Softmusk Info Pvt. Ltd congratulate the student on this accomplishment\nand wish him/her immense success in all future technical pursuits.",
        variables: [
          { key: "student_name", label: "Student Name", type: "text", required: true },
          { key: "reg_no", label: "Reg No", type: "text", required: false },
          { key: "college_name", label: "College Name", type: "text", required: true },
          { key: "dept", label: "Dept", type: "text", required: false },
          { key: "domain", label: "Domain", type: "text", required: true },
          { key: "start_date", label: "Start Date", type: "date", required: true },
          { key: "end_date", label: "End Date", type: "date", required: true },
        ],
      },
    ];

  for (const setupCfg of DEFAULT_SETUPS_CONFIG) {
    const matchingTmpl =
      allTemplates.find((t) => t.name.includes(setupCfg.templateMatch)) || allTemplates[0];
    if (!matchingTmpl) continue;

    const existing = await CertificateSetup.findOne({
      institutionId,
      $or: [
        { name: setupCfg.name },
        ...(setupCfg.name.includes("Internship Program") ? [{ name: "Softmusk Internship Program" }] : []),
      ],
    });

    if (!existing) {
      await CertificateSetup.create({
        institutionId,
        name: setupCfg.name,
        kind: "certificate",
        templateId: matchingTmpl._id,
        programText: setupCfg.programText,
        variables: setupCfg.variables,
        folderRule: "/{{year}}/{{program}}",
        createdBy: userId,
      });
      continue;
    }

    // Repair only broken links; never undo a design the user picked on purpose.
    const linkedOk =
      existing.templateId && allTemplates.some((t) => String(t._id) === String(existing.templateId));
    if (!linkedOk || existing.name !== setupCfg.name) {
      await CertificateSetup.updateOne(
        { _id: existing._id },
        { $set: { name: setupCfg.name, ...(linkedOk ? {} : { templateId: matchingTmpl._id }) } }
      );
    }
  }
}

export async function GET(req: Request) {
  try {
    const session = await requireSession(req);
    const institutionId = session.institutionId;

    if (isSoftmuskTenant(session.institution)) {
      await runOnce(`softmusk-setups:${institutionId}`, () => seedSoftmuskSetups(institutionId, session.userId));
    }
    await ensureStarterKit(session.institution, session.userId);
    await ensureSoftmuskOfferLetter(session.institution, session.userId);

    const kindParam = new URL(req.url).searchParams.get("kind");
    const filter: Record<string, unknown> = { institutionId };
    if (kindParam === "offer_letter") filter.kind = "offer_letter";
    else if (kindParam === "certificate") filter.kind = { $ne: "offer_letter" };

    const setups = await CertificateSetup.find(filter)
      .populate({ path: "templateId", match: { institutionId } })
      .sort({ createdAt: -1 });

    return NextResponse.json({ success: true, setups });
  } catch (err: unknown) {
    return apiError(err, "Fetch document setups error");
  }
}
