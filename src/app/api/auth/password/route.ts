import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { User } from "@/models";
import { ApiError, apiError, requireSession } from "@/lib/tenant";
import { cleanPassword } from "@/lib/validate";

/** Signed-in user changes their own password. */
export async function POST(req: Request) {
  try {
    const session = await requireSession(req, { allowNoTenant: true });
    const body = await req.json().catch(() => ({}));
    const current = String(body.currentPassword || "");
    const next = cleanPassword(body.newPassword);

    const user = await User.findById(session.userId);
    if (!user || !(await bcrypt.compare(current, user.passwordHash))) {
      throw new ApiError(400, "Current password is incorrect");
    }
    if (current === next) throw new ApiError(400, "Choose a password you haven't used here");

    user.passwordHash = await bcrypt.hash(next, 10);
    await user.save();
    return NextResponse.json({ success: true });
  } catch (err: unknown) {
    return apiError(err, "Change password error");
  }
}
