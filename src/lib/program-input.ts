import type mongoose from "mongoose";
import { CertificateSetup } from "@/models";
import { ApiError, isValidObjectId } from "@/lib/tenant";
import { cleanFormFields, FIELD_PRESETS, PROGRAM_TYPES } from "@/lib/program-form";

const TYPES = new Set<string>(PROGRAM_TYPES.map((t) => t.value));

async function checkSetup(id: unknown, institutionId: mongoose.Types.ObjectId, kind: "certificate" | "offer_letter") {
  if (id === null || id === "") return null;
  if (!isValidObjectId(id)) throw new ApiError(400, "Invalid design selected");
  const setup = await CertificateSetup.findOne({ _id: id, institutionId }).select("kind name");
  if (!setup) throw new ApiError(404, "Selected design was not found");
  if ((setup.kind || "certificate") !== kind) {
    throw new ApiError(400, `"${setup.name}" is not a${kind === "offer_letter" ? "n offer letter" : " certificate"} design`);
  }
  return setup._id;
}

/** Validate a create/update payload for a program. Only keys present in `body` are returned. */
export async function programPatch(
  body: Record<string, unknown>,
  institutionId: mongoose.Types.ObjectId,
  { creating = false } = {}
) {
  const patch: Record<string, unknown> = {};
  const has = (k: string) => creating || Object.prototype.hasOwnProperty.call(body, k);

  if (has("name")) {
    const name = String(body.name || "").trim().slice(0, 120);
    if (!name) throw new ApiError(400, "Program name is required");
    patch.name = name;
  }
  if (has("type")) patch.type = TYPES.has(String(body.type)) ? body.type : "internship";
  if (has("description")) patch.description = String(body.description || "").trim().slice(0, 2000);
  if (has("duration")) patch.duration = String(body.duration || "").trim().slice(0, 80);
  if (has("successMessage")) patch.successMessage = String(body.successMessage || "").trim().slice(0, 600);
  if (has("autoOfferLetter")) patch.autoOfferLetter = body.autoOfferLetter !== false;
  if (has("acceptingApplications")) patch.acceptingApplications = body.acceptingApplications !== false;
  if (Object.prototype.hasOwnProperty.call(body, "status")) {
    patch.status = body.status === "archived" ? "archived" : "active";
  }

  if (has("formFields")) {
    try {
      patch.formFields = cleanFormFields(body.formFields ?? FIELD_PRESETS.slice(0, 4));
    } catch (e) {
      throw new ApiError(400, (e as Error).message);
    }
  }

  if (has("defaults")) {
    const raw = (body.defaults || {}) as Record<string, unknown>;
    const defaults: Record<string, string> = {};
    for (const [k, v] of Object.entries(raw).slice(0, 30)) {
      const key = String(k).toLowerCase().replace(/[^a-z0-9_]/g, "_").slice(0, 40);
      const value = String(v ?? "").trim().slice(0, 300);
      if (/^[a-z]/.test(key) && value) defaults[key] = value;
    }
    patch.defaults = defaults;
  }

  if (has("offerSetupId")) patch.offerSetupId = await checkSetup(body.offerSetupId ?? null, institutionId, "offer_letter");
  if (has("certificateSetupId")) {
    patch.certificateSetupId = await checkSetup(body.certificateSetupId ?? null, institutionId, "certificate");
  }

  return patch as {
    name: string;
    [k: string]: unknown;
  };
}
