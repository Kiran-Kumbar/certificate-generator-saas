import type mongoose from "mongoose";
import { NextResponse } from "next/server";
import { Application, Program } from "@/models";
import { ApiError, apiError, isValidObjectId, requireSession, slugify } from "@/lib/tenant";
import { programPatch } from "@/lib/program-input";

type Ctx = { params: Promise<{ id: string }> };

async function findProgram(id: string, institutionId: mongoose.Types.ObjectId) {
  if (!isValidObjectId(id)) throw new ApiError(404, "Program not found");
  const program = await Program.findOne({ _id: id, institutionId });
  if (!program) throw new ApiError(404, "Program not found");
  return program;
}

export async function GET(req: Request, { params }: Ctx) {
  try {
    const session = await requireSession(req, { roles: ["super_admin", "admin", "staff"] });
    const program = await findProgram((await params).id, session.institutionId);
    return NextResponse.json({ success: true, program });
  } catch (err: unknown) {
    return apiError(err, "Could not load program");
  }
}

export async function PATCH(req: Request, { params }: Ctx) {
  try {
    const session = await requireSession(req, { roles: ["super_admin", "admin"] });
    const program = await findProgram((await params).id, session.institutionId);
    const body = await req.json().catch(() => ({}));
    const patch = await programPatch(body, session.institutionId);

    if (Object.prototype.hasOwnProperty.call(body, "slug")) {
      const slug = slugify(String(body.slug || ""));
      if (!slug) throw new ApiError(400, "Link name can't be empty");
      if (slug !== program.slug) {
        const taken = await Program.exists({ institutionId: session.institutionId, slug, _id: { $ne: program._id } });
        if (taken) throw new ApiError(409, `The link "${slug}" is already used by another program.`);
        program.slug = slug;
      }
    }

    program.set(patch);
    await program.save();
    return NextResponse.json({ success: true, program });
  } catch (err: unknown) {
    return apiError(err, "Could not update program");
  }
}

/** Delete a program with no applications. Programs with applications are archived instead. */
export async function DELETE(req: Request, { params }: Ctx) {
  try {
    const session = await requireSession(req, { roles: ["super_admin", "admin"] });
    const program = await findProgram((await params).id, session.institutionId);
    const used = await Application.exists({ institutionId: session.institutionId, programId: program._id });
    if (used) {
      program.status = "archived";
      program.acceptingApplications = false;
      await program.save();
      return NextResponse.json({ success: true, archived: true, message: "Program has applications, so it was archived." });
    }
    await Program.deleteOne({ _id: program._id, institutionId: session.institutionId });
    return NextResponse.json({ success: true, deleted: true });
  } catch (err: unknown) {
    return apiError(err, "Could not delete program");
  }
}
