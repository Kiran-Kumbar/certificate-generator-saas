import { NextResponse } from "next/server";
import { CertificateSetup, Program } from "@/models";
import { ApiError, apiError, ensureInstitutionSlug, requireSession, slugify } from "@/lib/tenant";
import { applicationCounts } from "@/services/applications";
import { ensureStarterKit } from "@/services/starter-kit";
import { ensureSoftmuskOfferLetter } from "@/services/softmusk-offer-letter";
import { programPatch } from "@/lib/program-input";

export async function GET(req: Request) {
  try {
    const session = await requireSession(req, { roles: ["super_admin", "admin", "staff"] });
    await ensureStarterKit(session.institution, session.userId).catch((e) => console.warn("starter kit", e));
    await ensureSoftmuskOfferLetter(session.institution, session.userId).catch((e) => console.warn("softmusk offer letter", e));
    const tenantSlug = await ensureInstitutionSlug(session.institution);

    const [programs, counts, setups] = await Promise.all([
      Program.find({ institutionId: session.institutionId }).sort({ status: 1, createdAt: -1 }).lean(),
      applicationCounts(session.institutionId),
      CertificateSetup.find({ institutionId: session.institutionId }).select("name kind").sort({ name: 1 }).lean(),
    ]);

    return NextResponse.json({
      success: true,
      tenantSlug,
      setups,
      programs: programs.map((p) => ({ ...p, counts: counts.get(String(p._id)) || { total: 0 } })),
    });
  } catch (err: unknown) {
    return apiError(err, "Could not load programs");
  }
}

export async function POST(req: Request) {
  try {
    const session = await requireSession(req, { roles: ["super_admin", "admin"] });
    const body = await req.json().catch(() => ({}));
    const patch = await programPatch(body, session.institutionId, { creating: true });

    const base = slugify(String(body.slug || patch.name)) || "program";
    let slug = base;
    for (let i = 2; await Program.exists({ institutionId: session.institutionId, slug }); i++) slug = `${base}-${i}`;
    if (body.slug && slug !== base) throw new ApiError(409, `The link "${base}" is already used by another program.`);

    const program = await Program.create({
      ...patch,
      slug,
      institutionId: session.institutionId,
      createdBy: session.userId,
    });
    return NextResponse.json({ success: true, program });
  } catch (err: unknown) {
    return apiError(err, "Could not create program");
  }
}
