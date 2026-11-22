import { NextResponse } from "next/server";
import { Application } from "@/models";
import { findPublicProgram, findPublicTenant, publicTenantView } from "@/lib/public-tenant";
import { validateSubmission, type FormField } from "@/lib/program-form";
import { issueOfferLetter, nextReferenceNo } from "@/services/applications";
import { getAppBaseUrl } from "@/services/certificate-engine";
import { clientIp, rateLimit } from "@/lib/rate-limit";

type Ctx = { params: Promise<{ tenant: string; program: string }> };

export const maxDuration = 60;

/** Public: the form for one program. */
export async function GET(_req: Request, { params }: Ctx) {
  try {
    const { tenant, program: programSlug } = await params;
    const inst = await findPublicTenant(tenant);
    if (!inst) return NextResponse.json({ error: "This application page doesn't exist." }, { status: 404 });
    const program = await findPublicProgram(inst._id, programSlug);
    if (!program) return NextResponse.json({ error: "This program isn't available." }, { status: 404 });

    return NextResponse.json({
      institution: publicTenantView(inst),
      program: {
        name: program.name,
        slug: program.slug,
        type: program.type,
        description: program.description || "",
        duration: program.duration || "",
        acceptingApplications: program.acceptingApplications,
        formFields: program.formFields,
      },
    });
  } catch (err) {
    console.error("public program", err);
    return NextResponse.json({ error: "This page is unavailable right now." }, { status: 500 });
  }
}

/**
 * Public: submit an application. The student only gets a reference number back; the
 * offer letter is generated for the institute and never returned here.
 */
export async function POST(req: Request, { params }: Ctx) {
  try {
    const ip = clientIp(req);
    if (!rateLimit(`apply:${ip}`, 8, 10 * 60 * 1000)) {
      return NextResponse.json({ error: "Too many submissions. Please try again in a few minutes." }, { status: 429 });
    }

    const { tenant, program: programSlug } = await params;
    const inst = await findPublicTenant(tenant);
    if (!inst) return NextResponse.json({ error: "This application page doesn't exist." }, { status: 404 });
    const program = await findPublicProgram(inst._id, programSlug);
    if (!program) return NextResponse.json({ error: "This program isn't available." }, { status: 404 });
    if (!program.acceptingApplications) {
      return NextResponse.json({ error: "Applications for this program are closed." }, { status: 410 });
    }

    const body = (await req.json().catch(() => null)) as { values?: Record<string, unknown>; website_url?: string; consent?: boolean } | null;
    if (!body || typeof body !== "object") return NextResponse.json({ error: "Invalid submission" }, { status: 400 });

    // Honeypot: real people never see or fill this field
    if (body.website_url) {
      return NextResponse.json({ success: true, referenceNo: "PENDING", message: program.successMessage || "" });
    }
    if (!body.consent) {
      return NextResponse.json({ error: "Please confirm that your details are correct." }, { status: 400 });
    }

    const { values, errors, ok } = validateSubmission(program.formFields as FormField[], body.values || {});
    if (!ok) return NextResponse.json({ error: "Please fix the highlighted fields", fieldErrors: errors }, { status: 400 });

    // Same person applying twice to the same program in a day: return the existing reference
    const recent = await Application.findOne({
      institutionId: inst._id,
      programId: program._id,
      email: values.email,
      createdAt: { $gte: new Date(Date.now() - 24 * 60 * 60 * 1000) },
    }).select("referenceNo");
    if (recent) {
      return NextResponse.json({
        success: true,
        duplicate: true,
        referenceNo: recent.referenceNo,
        message: "We already have your application for this program. Our team will be in touch.",
      });
    }

    const app = await Application.create({
      institutionId: inst._id,
      programId: program._id,
      referenceNo: await nextReferenceNo(inst),
      studentName: values.student_name,
      email: values.email,
      phone: values.phone,
      data: values,
      status: "submitted",
      history: [{ at: new Date(), type: "submitted", message: "Submitted through the public form" }],
    });

    if (program.autoOfferLetter && program.offerSetupId) {
      try {
        await issueOfferLetter({ institution: inst, program, app, baseUrl: getAppBaseUrl(req), by: "Automatic" });
      } catch (e) {
        console.error("Auto offer letter failed", e);
        app.history.push({
          at: new Date(),
          type: "offer_failed",
          message: `Automatic offer letter failed: ${e instanceof Error ? e.message : "unknown error"}`,
        });
        await app.save().catch(() => undefined);
      }
    }

    return NextResponse.json({
      success: true,
      referenceNo: app.referenceNo,
      message:
        program.successMessage ||
        `Thank you, ${String(values.student_name).split(" ")[0]}. Your application has been received. ${inst.name} will contact you with the next steps.`,
    });
  } catch (err) {
    console.error("public apply", err);
    return NextResponse.json({ error: "We couldn't submit your application. Please try again." }, { status: 500 });
  }
}
