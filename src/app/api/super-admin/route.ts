import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import mongoose from "mongoose";
import { Application, Certificate, Institution, Program, User } from "@/models";
import { ApiError, apiError, ensureInstitutionSlug, publicBranding, requireSession, slugify } from "@/lib/tenant";
import { cleanBrandingPatch, cleanCode, cleanEmail, cleanPassword, cleanUrl, optionalEmail, requireStr, str } from "@/lib/validate";
import { persistInlineImage } from "@/services/storage";
import { ensureStarterKit } from "@/services/starter-kit";

type CountRow = { _id: mongoose.Types.ObjectId; n: number };

async function countBy(model: mongoose.Model<any>, match: Record<string, unknown> = {}) {  // eslint-disable-line @typescript-eslint/no-explicit-any
  const rows: CountRow[] = await model.aggregate([
    { $match: { institutionId: { $exists: true, $ne: null }, ...match } },
    { $group: { _id: "$institutionId", n: { $sum: 1 } } },
  ]);
  return new Map(rows.map((r) => [String(r._id), r.n]));
}

export async function GET(req: Request) {
  try {
    await requireSession(req, { roles: ["super_admin"], allowNoTenant: true });

    const [institutions, certs, offers, apps, programs, users] = await Promise.all([
      Institution.find().sort({ createdAt: -1 }).lean(),
      countBy(Certificate, { documentType: { $ne: "offer_letter" } }),
      countBy(Certificate, { documentType: "offer_letter" }),
      countBy(Application),
      countBy(Program),
      countBy(User),
    ]);

    const sum = (m: Map<string, number>) => [...m.values()].reduce((a, b) => a + b, 0);
    const tenants = institutions.map((inst) => {
      const id = String(inst._id);
      return {
        _id: id,
        name: inst.name,
        code: inst.code,
        slug: inst.slug || "",
        email: inst.email,
        phone: inst.phone || "",
        website: inst.website || "",
        status: inst.status,
        createdAt: inst.createdAt,
        branding: publicBranding(inst as never),
        counts: {
          certificates: certs.get(id) || 0,
          offerLetters: offers.get(id) || 0,
          applications: apps.get(id) || 0,
          programs: programs.get(id) || 0,
          users: users.get(id) || 0,
        },
      };
    });

    return NextResponse.json({
      success: true,
      stats: {
        totalInstitutions: institutions.length,
        activeInstitutions: institutions.filter((i) => i.status === "active").length,
        totalCertificates: sum(certs),
        totalOfferLetters: sum(offers),
        totalApplications: sum(apps),
        totalUsers: sum(users),
      },
      tenants,
    });
  } catch (err: unknown) {
    return apiError(err, "Super admin fetch error");
  }
}

export async function POST(req: Request) {
  try {
    const session = await requireSession(req, { roles: ["super_admin"], allowNoTenant: true });
    const body = await req.json().catch(() => ({}));

    const name = requireStr(body.name, "Institution name", 160);
    const code = cleanCode(body.code);
    const email = cleanEmail(body.email, "Institution email");
    const adminName = requireStr(body.adminName, "Admin name", 120);
    const adminEmail = optionalEmail(body.adminEmail, "Admin email") || email;
    const adminPassword = cleanPassword(body.adminPassword);

    if (await Institution.exists({ code })) throw new ApiError(409, `Short code ${code} is already taken`);
    if (await User.exists({ email: adminEmail })) {
      throw new ApiError(409, `${adminEmail} already has an account. Use a different admin email.`);
    }

    let slug = slugify(str(body.slug, 60) || code);
    if (slug && (await Institution.exists({ slug }))) {
      throw new ApiError(409, `Public link /apply/${slug} is already taken`);
    }
    if (!slug) slug = "";

    const branding = cleanBrandingPatch(body.branding);
    const institution = await Institution.create({
      name,
      code,
      slug: slug || undefined,
      email,
      phone: str(body.phone, 40) || undefined,
      website: cleanUrl(body.website, "Website") || undefined,
      address: str(body.address, 300) || undefined,
      certificatePrefix: cleanCode(body.certificatePrefix || code),
      branding: {
        logoUrl: branding["branding.logoUrl"] || undefined,
        primaryColor: branding["branding.primaryColor"] || undefined,
        accentColor: branding["branding.accentColor"] || undefined,
        tagline: branding["branding.tagline"] || undefined,
      },
      status: "active",
    });

    let admin;
    try {
      if (institution.branding?.logoUrl?.startsWith("data:")) {
        institution.branding.logoUrl = await persistInlineImage(
          institution.branding.logoUrl,
          `institutions/${institution._id}/branding`,
          "logo"
        );
        await institution.save();
      }
      admin = await User.create({
        institutionId: institution._id,
        name: adminName,
        email: adminEmail,
        passwordHash: await bcrypt.hash(adminPassword, 10),
        role: "admin",
        status: "active",
      });
    } catch (err) {
      await Institution.deleteOne({ _id: institution._id });
      throw err;
    }

    await ensureInstitutionSlug(institution);
    await ensureStarterKit(institution, (admin._id as mongoose.Types.ObjectId) || session.userId);

    return NextResponse.json({
      success: true,
      institution: { _id: institution._id, name, code, slug: institution.slug },
      admin: { _id: admin._id, name: admin.name, email: admin.email },
    });
  } catch (err: unknown) {
    return apiError(err, "Tenant creation error");
  }
}
