import { NextResponse } from "next/server";
import { Application, Program, type IProgram } from "@/models";
import { ApiError, apiError, isValidObjectId, requireSession } from "@/lib/tenant";
import {
  applyTransition,
  issueApplicationCertificate,
  issueOfferLetter,
  STATUS_TRANSITIONS,
} from "@/services/applications";
import { getAppBaseUrl } from "@/services/certificate-engine";

export const maxDuration = 300;

/**
 * Run one action on many applications: { ids: string[], action, certificateData? }.
 * Documents are generated one at a time so a failure only affects its own row.
 */
export async function POST(req: Request) {
  try {
    const session = await requireSession(req, { roles: ["super_admin", "admin", "staff"] });
    const body = await req.json().catch(() => ({}));
    const action = String(body.action || "");
    const ids: string[] = Array.isArray(body.ids) ? body.ids.filter(isValidObjectId).slice(0, 200) : [];
    if (!ids.length) throw new ApiError(400, "Select at least one application");
    if (action !== "issue_offer" && action !== "issue_certificate" && !STATUS_TRANSITIONS[action]) {
      throw new ApiError(400, "Unknown action");
    }

    const extra: Record<string, unknown> = {};
    for (const [k, v] of Object.entries((body.certificateData || {}) as Record<string, unknown>).slice(0, 20)) {
      const key = String(k).toLowerCase().replace(/[^a-z0-9_]/g, "_").slice(0, 40);
      const value = String(v ?? "").trim().slice(0, 300);
      if (/^[a-z]/.test(key) && value) extra[key] = value;
    }

    const apps = await Application.find({ _id: { $in: ids }, institutionId: session.institutionId });
    const programs = await Program.find({
      _id: { $in: [...new Set(apps.map((a) => String(a.programId)))] },
      institutionId: session.institutionId,
    });
    const programMap = new Map<string, IProgram>(programs.map((p) => [String(p._id), p]));
    const by = session.user.name || session.user.email;
    const baseUrl = getAppBaseUrl(req);

    const results: { id: string; ok: boolean; error?: string }[] = [];
    for (const app of apps) {
      try {
        const program = programMap.get(String(app.programId));
        if (!program) throw new Error("Program not found");
        if (action === "issue_offer") {
          await issueOfferLetter({ institution: session.institution, program, app, baseUrl, by, extra });
        } else if (action === "issue_certificate") {
          await issueApplicationCertificate({ institution: session.institution, program, app, baseUrl, by, extra });
        } else {
          applyTransition(app, action, by);
          await app.save();
        }
        results.push({ id: String(app._id), ok: true });
      } catch (e) {
        results.push({ id: String(app._id), ok: false, error: e instanceof Error ? e.message : "Failed" });
      }
    }

    const succeeded = results.filter((r) => r.ok).length;
    return NextResponse.json({ success: true, succeeded, failed: results.length - succeeded, results });
  } catch (err: unknown) {
    return apiError(err, "Bulk action failed");
  }
}
