import { NextResponse } from "next/server";
import { Institution } from "@/models";
import { setActAsCookie } from "@/lib/auth";
import { ApiError, apiError, isValidObjectId, requireSession } from "@/lib/tenant";

/** Super admin enters (or leaves, with `institutionId: null`) a tenant's workspace. */
export async function POST(req: Request) {
  try {
    await requireSession(req, { roles: ["super_admin"], allowNoTenant: true });
    const body = await req.json().catch(() => ({}));
    const target = body.institutionId ?? null;

    if (target === null) {
      const res = NextResponse.json({ success: true, redirectTo: "/super-admin" });
      setActAsCookie(res, null);
      return res;
    }

    if (!isValidObjectId(target)) throw new ApiError(400, "Choose an institution");
    const inst = await Institution.findById(target).select("_id name");
    if (!inst) throw new ApiError(404, "Institution not found");

    const res = NextResponse.json({ success: true, redirectTo: "/dashboard", institution: { _id: inst._id, name: inst.name } });
    setActAsCookie(res, String(inst._id));
    return res;
  } catch (err: unknown) {
    return apiError(err, "Switch workspace error");
  }
}
