import { NextResponse } from "next/server";
import { Application, Certificate, Program } from "@/models";
import { ApiError, apiError, isValidObjectId, requireSession, type TenantSession } from "@/lib/tenant";
import { validateSubmission, type FormField } from "@/lib/program-form";
import {
  applyTransition,
  issueApplicationCertificate,
  issueOfferLetter,
  STATUS_TRANSITIONS,
} from "@/services/applications";
import { getAppBaseUrl } from "@/services/certificate-engine";

type Ctx = { params: Promise<{ id: string }> };

async function load(session: TenantSession, id: string) {
  if (!isValidObjectId(id)) throw new ApiError(404, "Application not found");
  const app = await Application.findOne({ _id: id, institutionId: session.institutionId });
  if (!app) throw new ApiError(404, "Application not found");
  const program = await Program.findOne({ _id: app.programId, institutionId: session.institutionId });
  if (!program) throw new ApiError(404, "This application's program no longer exists");
  return { app, program };
}

async function detail(session: TenantSession, id: string) {
  const { app, program } = await load(session, id);
  const ids = [app.offerLetterId, app.certificateId].filter((x): x is NonNullable<typeof x> => Boolean(x));
  const docs = ids.length
    ? await Certificate.find({ _id: { $in: ids }, institutionId: session.institutionId })
        .select("certificateNumber status documentType verificationToken issuedAt lastEmailedAt lastEmailedTo")
        .lean()
    : [];
  const byId = new Map(docs.map((d) => [String(d._id), d]));
  return {
    application: app.toObject(),
    program: {
      _id: program._id,
      name: program.name,
      type: program.type,
      duration: program.duration,
      formFields: program.formFields,
      offerSetupId: program.offerSetupId,
      certificateSetupId: program.certificateSetupId,
    },
    offerLetter: app.offerLetterId ? byId.get(String(app.offerLetterId)) || null : null,
    certificate: app.certificateId ? byId.get(String(app.certificateId)) || null : null,
  };
}

export async function GET(req: Request, { params }: Ctx) {
  try {
    const session = await requireSession(req, { roles: ["super_admin", "admin", "staff"] });
    return NextResponse.json({ success: true, ...(await detail(session, (await params).id)) });
  } catch (err: unknown) {
    return apiError(err, "Could not load application");
  }
}

/**
 * Update an application. Body:
 *   { action: "issue_offer" | "issue_certificate" | "start" | "complete" | "reject" | "withdraw" | "reopen" | "update",
 *     data?: {...form values},  certificateData?: { end_date, grade, ... },  notes?: string }
 */
export async function PATCH(req: Request, { params }: Ctx) {
  try {
    const session = await requireSession(req, { roles: ["super_admin", "admin", "staff"] });
    const id = (await params).id;
    const { app, program } = await load(session, id);
    const body = await req.json().catch(() => ({}));
    const action = String(body.action || "update");
    const by = session.user.name || session.user.email;
    const baseUrl = getAppBaseUrl(req);

    if (typeof body.notes === "string") app.notes = body.notes.trim().slice(0, 4000);

    if (body.data && typeof body.data === "object") {
      const { values, errors, ok } = validateSubmission(program.formFields as FormField[], {
        ...(app.data as Record<string, unknown>),
        ...body.data,
      });
      if (!ok) return NextResponse.json({ error: "Please fix the highlighted fields", fieldErrors: errors }, { status: 400 });
      app.data = { ...(app.data as Record<string, unknown>), ...values };
      app.markModified("data");
      app.studentName = values.student_name || app.studentName;
      app.email = values.email || app.email;
      app.phone = values.phone || app.phone;
      app.history.push({ at: new Date(), type: "edited", message: "Details updated", by });
    }

    const extra: Record<string, unknown> = {};
    if (body.certificateData && typeof body.certificateData === "object") {
      for (const [k, v] of Object.entries(body.certificateData as Record<string, unknown>).slice(0, 20)) {
        const key = String(k).toLowerCase().replace(/[^a-z0-9_]/g, "_").slice(0, 40);
        const value = String(v ?? "").trim().slice(0, 300);
        if (/^[a-z]/.test(key) && value) extra[key] = value;
      }
    }

    if (action === "issue_offer") {
      await app.save();
      await issueOfferLetter({ institution: session.institution, program, app, baseUrl, by, extra });
    } else if (action === "issue_certificate") {
      await app.save();
      await issueApplicationCertificate({ institution: session.institution, program, app, baseUrl, by, extra });
    } else if (STATUS_TRANSITIONS[action]) {
      applyTransition(app, action, by);
      await app.save();
    } else if (action === "update") {
      await app.save();
    } else {
      throw new ApiError(400, "Unknown action");
    }

    return NextResponse.json({ success: true, ...(await detail(session, id)) });
  } catch (err: unknown) {
    return apiError(err, "Could not update application");
  }
}

/** Delete an application (its issued documents are kept and stay verifiable). */
export async function DELETE(req: Request, { params }: Ctx) {
  try {
    const session = await requireSession(req, { roles: ["super_admin", "admin"] });
    const id = (await params).id;
    if (!isValidObjectId(id)) throw new ApiError(404, "Application not found");
    const res = await Application.deleteOne({ _id: id, institutionId: session.institutionId });
    if (!res.deletedCount) throw new ApiError(404, "Application not found");
    return NextResponse.json({ success: true });
  } catch (err: unknown) {
    return apiError(err, "Could not delete application");
  }
}
