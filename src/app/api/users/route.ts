import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { User } from "@/models";
import { ApiError, apiError, isValidObjectId, requireSession } from "@/lib/tenant";
import { cleanEmail, cleanPassword, str } from "@/lib/validate";

/** Team members of the current workspace. */
export async function GET(req: Request) {
  try {
    const session = await requireSession(req);
    const users = await User.find({ institutionId: session.institutionId })
      .select("name email role status createdAt")
      .sort({ createdAt: 1 })
      .lean();
    return NextResponse.json({ success: true, users, me: String(session.userId) });
  } catch (err: unknown) {
    return apiError(err, "Fetch team error");
  }
}

export async function POST(req: Request) {
  try {
    const session = await requireSession(req, { roles: ["super_admin", "admin"] });
    const body = await req.json().catch(() => ({}));
    const name = str(body.name, 120);
    if (!name) throw new ApiError(400, "Name is required");
    const email = cleanEmail(body.email);
    const password = cleanPassword(body.password);
    if (await User.exists({ email })) throw new ApiError(409, `${email} already has an account`);

    const user = await User.create({
      institutionId: session.institutionId,
      name,
      email,
      passwordHash: await bcrypt.hash(password, 10),
      role: body.role === "admin" ? "admin" : "staff",
      status: "active",
    });
    return NextResponse.json({
      success: true,
      user: { _id: user._id, name: user.name, email: user.email, role: user.role, status: user.status },
    });
  } catch (err: unknown) {
    return apiError(err, "Add team member error");
  }
}

/** Body: { id, role?, status?, password? } */
export async function PATCH(req: Request) {
  try {
    const session = await requireSession(req, { roles: ["super_admin", "admin"] });
    const body = await req.json().catch(() => ({}));
    if (!isValidObjectId(body.id)) throw new ApiError(400, "Choose a team member");

    const target = await User.findOne({ _id: body.id, institutionId: session.institutionId });
    if (!target || target.role === "super_admin") throw new ApiError(404, "Team member not found");
    const isSelf = String(target._id) === String(session.userId);

    if (body.role !== undefined) {
      if (isSelf) throw new ApiError(400, "You can't change your own role");
      target.role = body.role === "admin" ? "admin" : "staff";
    }
    if (body.status !== undefined) {
      if (isSelf) throw new ApiError(400, "You can't suspend your own account");
      if (body.status !== "active" && body.status !== "suspended") throw new ApiError(400, "Invalid status");
      target.status = body.status;
    }
    if (body.password !== undefined) {
      target.passwordHash = await bcrypt.hash(cleanPassword(body.password), 10);
    }

    // Never leave a workspace without an active admin.
    if (target.isModified("role") || target.isModified("status")) {
      const otherAdmins = await User.countDocuments({
        institutionId: session.institutionId,
        role: "admin",
        status: "active",
        _id: { $ne: target._id },
      });
      const stillAdmin = target.role === "admin" && target.status === "active";
      if (!stillAdmin && otherAdmins === 0) {
        throw new ApiError(400, "Keep at least one active admin in this workspace");
      }
    }

    await target.save();
    return NextResponse.json({ success: true });
  } catch (err: unknown) {
    return apiError(err, "Update team member error");
  }
}
