import mongoose from "mongoose";
import {
  Application,
  Certificate,
  Counter,
  type IApplication,
  type IInstitution,
  type IProgram,
} from "@/models";
import { issueDocument } from "@/services/issue-document";
import { formatCertificateDate } from "@/lib/format-date";
import { ApiError } from "@/lib/tenant";

const TYPE_LABEL: Record<string, string> = {
  internship: "Internship",
  course: "Course",
  workshop: "Workshop",
  training: "Training",
  other: "Program",
};

/** Per-tenant application reference, e.g. SM-APP-2026-00042. */
export async function nextReferenceNo(institution: IInstitution) {
  const year = new Date().getFullYear();
  const base = (institution.certificatePrefix || institution.code || "APP").toUpperCase();
  const prefix = `${base}-APP`;
  const counter = await Counter.findOneAndUpdate(
    { institutionId: institution._id, year, prefix },
    { $inc: { sequence: 1 } },
    { new: true, upsert: true }
  );
  return `${prefix}-${year}-${String(counter.sequence).padStart(5, "0")}`;
}

/**
 * Data used to render the offer letter and certificate: program defaults, then what the
 * student submitted, then any overrides staff entered (e.g. final end date).
 */
export function documentData(
  program: IProgram,
  app: IApplication,
  extra: Record<string, unknown> = {}
): Record<string, unknown> {
  const defaults = (program.defaults || {}) as Record<string, unknown>;
  const submitted = (app.data || {}) as Record<string, unknown>;
  const merged: Record<string, unknown> = {
    ...defaults,
    ...submitted,
    ...extra,
  };
  merged.student_name = merged.student_name || app.studentName;
  merged.email = merged.email || app.email;
  merged.program_name = program.name;
  merged.program_type = TYPE_LABEL[program.type] || "Program";
  merged.duration = merged.duration || program.duration || "";
  merged.domain = merged.domain || defaults.domain || program.name;
  merged.reference_no = app.referenceNo;
  for (const k of Object.keys(merged)) {
    if (k.includes("date") && typeof merged[k] === "string" && /^\d{4}-\d{2}-\d{2}$/.test(merged[k] as string)) {
      merged[k] = formatCertificateDate(merged[k] as string);
    }
  }
  return merged;
}

function event(type: string, message: string, by?: string) {
  return { at: new Date(), type, message, by };
}

/** Issue (or re-use) the offer letter for an application. */
export async function issueOfferLetter(opts: {
  institution: IInstitution;
  program: IProgram;
  app: IApplication;
  baseUrl: string;
  by?: string;
  extra?: Record<string, unknown>;
}) {
  const { institution, program, app } = opts;
  if (app.offerLetterId) {
    const existing = await Certificate.findOne({ _id: app.offerLetterId, institutionId: institution._id });
    if (existing && existing.status !== "revoked") return existing;
  }
  if (!program.offerSetupId) {
    throw new ApiError(409, "This program has no offer letter design. Choose one on the Programs page.");
  }

  const { doc } = await issueDocument({
    institution,
    setupId: program.offerSetupId,
    recipientData: documentData(program, app, opts.extra),
    baseUrl: opts.baseUrl,
    documentType: "offer_letter",
    applicationId: app._id as mongoose.Types.ObjectId,
    programId: program._id as mongoose.Types.ObjectId,
  });

  app.offerLetterId = doc._id as mongoose.Types.ObjectId;
  if (app.status === "submitted") app.status = "offer_issued";
  app.history.push(event("offer_issued", `Offer letter ${doc.certificateNumber} issued`, opts.by));
  await app.save();
  return doc;
}

/** Issue the completion certificate for an application. */
export async function issueApplicationCertificate(opts: {
  institution: IInstitution;
  program: IProgram;
  app: IApplication;
  baseUrl: string;
  by?: string;
  extra?: Record<string, unknown>;
}) {
  const { institution, program, app } = opts;
  if (["rejected", "withdrawn"].includes(app.status)) {
    throw new ApiError(409, "Re-open this application before issuing a certificate.");
  }
  if (app.certificateId) {
    const existing = await Certificate.findOne({ _id: app.certificateId, institutionId: institution._id });
    if (existing && existing.status !== "revoked") return existing;
  }
  if (!program.certificateSetupId) {
    throw new ApiError(409, "This program has no certificate design. Choose one on the Programs page.");
  }

  const extra = { ...(opts.extra || {}) };
  if (!extra.end_date && !(app.data as Record<string, unknown>)?.end_date) {
    extra.end_date = new Date().toISOString().slice(0, 10);
  }
  // Keep the staff-entered completion details on the application for future re-issues
  if (Object.keys(extra).length) {
    app.data = { ...(app.data || {}), ...extra };
    app.markModified("data");
  }

  const { doc } = await issueDocument({
    institution,
    setupId: program.certificateSetupId,
    recipientData: documentData(program, app),
    baseUrl: opts.baseUrl,
    documentType: "certificate",
    applicationId: app._id as mongoose.Types.ObjectId,
    programId: program._id as mongoose.Types.ObjectId,
  });

  app.certificateId = doc._id as mongoose.Types.ObjectId;
  app.status = "certified";
  app.completedAt = app.completedAt || new Date();
  app.history.push(event("certified", `Certificate ${doc.certificateNumber} issued`, opts.by));
  await app.save();
  return doc;
}

export const STATUS_TRANSITIONS: Record<string, { to: IApplication["status"]; message: string }> = {
  start: { to: "in_progress", message: "Marked as in progress" },
  complete: { to: "completed", message: "Marked as completed" },
  reject: { to: "rejected", message: "Application rejected" },
  withdraw: { to: "withdrawn", message: "Marked as withdrawn" },
  reopen: { to: "submitted", message: "Application re-opened" },
};

/** Statuses each manual transition may start from; stops e.g. a bulk "complete" from downgrading a certified student. */
const ALLOWED_FROM: Record<string, IApplication["status"][]> = {
  start: ["submitted", "offer_issued", "completed"],
  complete: ["submitted", "offer_issued", "in_progress"],
  reject: ["submitted", "offer_issued", "in_progress", "completed"],
  withdraw: ["submitted", "offer_issued", "in_progress", "completed"],
  reopen: ["rejected", "withdrawn"],
};

export function applyTransition(app: IApplication, action: string, by?: string) {
  const t = STATUS_TRANSITIONS[action];
  if (!t) throw new ApiError(400, "Unknown action");
  const allowedFrom = ALLOWED_FROM[action];
  if (allowedFrom && !allowedFrom.includes(app.status)) {
    throw new ApiError(409, `Can't ${action === "start" ? "start" : action} an application that is ${app.status.replace(/_/g, " ")}`);
  }
  let to = t.to;
  if (action === "reopen") {
    to = app.certificateId ? "certified" : app.offerLetterId ? "offer_issued" : "submitted";
  }
  if (action === "complete") app.completedAt = new Date();
  app.status = to;
  app.history.push(event(action, t.message, by));
}

export async function applicationCounts(institutionId: mongoose.Types.ObjectId) {
  const rows = await Application.aggregate([
    { $match: { institutionId } },
    { $group: { _id: { programId: "$programId", status: "$status" }, count: { $sum: 1 } } },
  ]);
  const byProgram = new Map<string, Record<string, number>>();
  for (const r of rows) {
    const key = String(r._id.programId);
    const entry = byProgram.get(key) || { total: 0 };
    entry[r._id.status] = (entry[r._id.status] || 0) + r.count;
    entry.total += r.count;
    byProgram.set(key, entry);
  }
  return byProgram;
}
