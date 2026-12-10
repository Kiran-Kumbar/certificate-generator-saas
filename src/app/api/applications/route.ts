import { after, NextResponse } from "next/server";
import mongoose from "mongoose";
import { Application, Certificate, Program } from "@/models";
import { ApiError, apiError, isValidObjectId, requireSession } from "@/lib/tenant";
import { validateSubmission, type FormField } from "@/lib/program-form";
import { issueOfferLetter, nextReferenceNo } from "@/services/applications";
import { getAppBaseUrl } from "@/services/certificate-engine";
import { ensureSoftmuskOfferLetter } from "@/services/softmusk-offer-letter";

const STATUSES = new Set(["submitted", "offer_issued", "in_progress", "completed", "certified", "rejected", "withdrawn"]);

function escapeRegex(s: string) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** List applications with filters: ?programId=&status=&q=&page=&limit= */
export async function GET(req: Request) {
  try {
    const session = await requireSession(req, { roles: ["super_admin", "admin", "staff"] });
    // One-time setup; the list doesn't need it, so it runs after the response is sent.
    after(() => ensureSoftmuskOfferLetter(session.institution, session.userId).catch((e) => console.warn("softmusk offer letter", e)));
    const url = new URL(req.url);
    const programId = url.searchParams.get("programId");
    const status = url.searchParams.get("status");
    const q = (url.searchParams.get("q") || "").trim().slice(0, 100);
    const page = Math.max(1, Number(url.searchParams.get("page")) || 1);
    const limit = Math.min(200, Math.max(1, Number(url.searchParams.get("limit")) || 50));

    const filter: Record<string, unknown> = { institutionId: session.institutionId };
    if (programId && isValidObjectId(programId)) filter.programId = programId;
    if (status && STATUSES.has(status)) filter.status = status;
    if (q) {
      const rx = new RegExp(escapeRegex(q), "i");
      filter.$or = [{ studentName: rx }, { email: rx }, { referenceNo: rx }, { phone: rx }, { "data.college_name": rx }];
    }

    const [items, total, statusRows, programs] = await Promise.all([
      Application.find(filter)
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      Application.countDocuments(filter),
      Application.aggregate([
        {
          $match: {
            institutionId: session.institutionId,
            ...(programId && isValidObjectId(programId) ? { programId: new mongoose.Types.ObjectId(programId) } : {}),
          },
        },
        { $group: { _id: "$status", count: { $sum: 1 } } },
      ]),
      Program.find({ institutionId: session.institutionId })
        .select("name slug type status offerSetupId certificateSetupId formFields duration")
        .sort({ createdAt: -1 })
        .lean(),
    ]);

    const docIds = items.flatMap((a) => [a.offerLetterId, a.certificateId]).filter((x): x is NonNullable<typeof x> => Boolean(x));
    const docs = docIds.length
      ? await Certificate.find({ _id: { $in: docIds }, institutionId: session.institutionId })
          .select("certificateNumber status documentType verificationToken lastEmailedAt")
          .lean()
      : [];
    const docMap = new Map(docs.map((d) => [String(d._id), d]));

    const statusCounts: Record<string, number> = { all: 0 };
    for (const r of statusRows) {
      statusCounts[r._id] = r.count;
      statusCounts.all += r.count;
    }

    return NextResponse.json({
      success: true,
      total,
      page,
      limit,
      statusCounts,
      programs,
      applications: items.map((a) => ({
        ...a,
        offerLetter: a.offerLetterId ? docMap.get(String(a.offerLetterId)) || null : null,
        certificate: a.certificateId ? docMap.get(String(a.certificateId)) || null : null,
      })),
    });
  } catch (err: unknown) {
    return apiError(err, "Could not load applications");
  }
}

/** Staff add an application on a student's behalf (walk-in, phone enquiry, ...). */
export async function POST(req: Request) {
  try {
    const session = await requireSession(req, { roles: ["super_admin", "admin", "staff"] });
    const body = await req.json().catch(() => ({}));
    if (!isValidObjectId(body.programId)) throw new ApiError(400, "Choose a program");
    const program = await Program.findOne({ _id: body.programId, institutionId: session.institutionId });
    if (!program) throw new ApiError(404, "Program not found");

    const { values, errors, ok } = validateSubmission(program.formFields as FormField[], body.data || {});
    if (!ok) return NextResponse.json({ error: "Please fix the highlighted fields", fieldErrors: errors }, { status: 400 });

    const app = await Application.create({
      institutionId: session.institutionId,
      programId: program._id,
      referenceNo: await nextReferenceNo(session.institution),
      studentName: values.student_name,
      email: values.email,
      phone: values.phone,
      data: values,
      status: "submitted",
      history: [{ at: new Date(), type: "created", message: "Added by staff", by: session.user.name || session.user.email }],
    });

    let offerError: string | null = null;
    if (body.issueOffer !== false && program.autoOfferLetter && program.offerSetupId) {
      try {
        await issueOfferLetter({
          institution: session.institution,
          program,
          app,
          baseUrl: getAppBaseUrl(req),
          by: session.user.name || session.user.email,
        });
      } catch (e) {
        offerError = e instanceof Error ? e.message : "Offer letter could not be generated";
      }
    }

    return NextResponse.json({ success: true, application: app, offerError });
  } catch (err: unknown) {
    return apiError(err, "Could not add application");
  }
}
