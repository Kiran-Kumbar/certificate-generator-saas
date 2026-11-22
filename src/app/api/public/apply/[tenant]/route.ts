import { NextResponse } from "next/server";
import { Program } from "@/models";
import { findPublicTenant, publicTenantView } from "@/lib/public-tenant";

/** Public: the institute's open programs. Exposes branding and program summaries only. */
export async function GET(_req: Request, { params }: { params: Promise<{ tenant: string }> }) {
  try {
    const inst = await findPublicTenant((await params).tenant);
    if (!inst) return NextResponse.json({ error: "This application page doesn't exist." }, { status: 404 });

    const programs = await Program.find({ institutionId: inst._id, status: "active", acceptingApplications: true })
      .select("name slug type description duration -_id")
      .sort({ createdAt: 1 })
      .lean();

    return NextResponse.json({ institution: publicTenantView(inst), programs });
  } catch (err) {
    console.error("public tenant", err);
    return NextResponse.json({ error: "This page is unavailable right now." }, { status: 500 });
  }
}
