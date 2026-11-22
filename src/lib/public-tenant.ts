import type mongoose from "mongoose";
import { dbConnect } from "@/lib/mongodb";
import { Institution, Program } from "@/models";
import { publicBranding } from "@/lib/tenant";

const SLUG_RE = /^[a-z0-9][a-z0-9-]{0,59}$/;

/** Look up an active tenant by its public slug (or legacy code). */
export async function findPublicTenant(rawSlug: string) {
  await dbConnect();
  const slug = decodeURIComponent(String(rawSlug || "")).toLowerCase().trim();
  if (!SLUG_RE.test(slug)) return null;
  const inst =
    (await Institution.findOne({ slug, status: "active" })) ||
    (await Institution.findOne({ slug: { $exists: false }, code: slug.toUpperCase(), status: "active" }));
  return inst;
}

/** Branding safe to show on public pages: no internal contact details beyond website/email. */
export function publicTenantView(inst: NonNullable<Awaited<ReturnType<typeof findPublicTenant>>>) {
  const b = publicBranding(inst);
  return {
    name: b.name,
    slug: b.slug,
    logoUrl: b.logoUrl,
    primaryColor: b.primaryColor,
    accentColor: b.accentColor,
    tagline: b.tagline,
    website: b.website,
    email: b.email,
  };
}

export async function findPublicProgram(institutionId: mongoose.Types.ObjectId, rawSlug: string) {
  const slug = decodeURIComponent(String(rawSlug || "")).toLowerCase().trim();
  if (!SLUG_RE.test(slug)) return null;
  return Program.findOne({ institutionId, slug, status: "active" });
}
