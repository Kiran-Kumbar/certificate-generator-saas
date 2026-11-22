"use client";

import { cachedFetch } from "@/lib/client-cache";
import { DatePicker } from "@/components/ui/date-picker";
import * as React from "react";
import { Award, FileText } from "lucide-react";
import { Badge, Field, Input, Select, Textarea, formatDate, type Tone } from "@/components/ui/kit";
import { APPLICATION_STATUSES, type ApplicationStatus, type FormField } from "@/lib/program-form";
import { cn } from "@/lib/utils";

/* ------------------------------- Types ------------------------------- */

export interface DocSummary {
  _id: string;
  certificateNumber: string;
  status: "draft" | "issued" | "revoked";
  documentType?: "certificate" | "offer_letter";
  verificationToken?: string;
  issuedAt?: string;
  lastEmailedAt?: string;
  lastEmailedTo?: string;
}

export interface ProgramSummary {
  _id: string;
  name: string;
  slug?: string;
  type?: string;
  status?: string;
  duration?: string;
  offerSetupId?: string | null;
  certificateSetupId?: string | null;
  formFields: FormField[];
}

export interface HistoryEvent {
  at: string;
  type: string;
  message: string;
  by?: string;
}

export interface ApplicationRow {
  _id: string;
  programId: string;
  referenceNo: string;
  studentName: string;
  email?: string;
  phone?: string;
  data: Record<string, unknown>;
  status: ApplicationStatus;
  offerLetterId?: string;
  certificateId?: string;
  notes?: string;
  history: HistoryEvent[];
  submittedAt?: string;
  completedAt?: string;
  createdAt: string;
  offerLetter: DocSummary | null;
  certificate: DocSummary | null;
}

export interface ApplicationDetail {
  application: Omit<ApplicationRow, "offerLetter" | "certificate">;
  program: ProgramSummary;
  offerLetter: DocSummary | null;
  certificate: DocSummary | null;
}

export type ApplicationAction =
  | "issue_offer"
  | "issue_certificate"
  | "start"
  | "complete"
  | "reject"
  | "withdraw"
  | "reopen";

/* ------------------------------ Fetching ----------------------------- */

export class RequestError extends Error {
  fieldErrors?: Record<string, string>;
  constructor(message: string, fieldErrors?: Record<string, string>) {
    super(message);
    this.fieldErrors = fieldErrors;
  }
}

/** JSON fetch that throws a readable error (with any field errors) on a non-2xx response. */
export async function requestJson<T>(url: string, init?: { method?: string; body?: unknown }): Promise<T> {
  const method = init?.method || "GET";
  // Plain GETs go through the page cache so revisits render instantly.
  const res =
    method === "GET" && init?.body === undefined
      ? await cachedFetch(url)
      : await fetch(url, {
          method,
          cache: "no-store",
          headers: init?.body !== undefined ? { "Content-Type": "application/json" } : undefined,
          body: init?.body !== undefined ? JSON.stringify(init.body) : undefined,
        });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new RequestError(
      (data && typeof data.error === "string" && data.error) || "Something went wrong. Please try again.",
      data?.fieldErrors
    );
  }
  return data as T;
}

export function errorMessage(e: unknown, fallback = "Something went wrong") {
  return e instanceof Error && e.message ? e.message : fallback;
}

/* ------------------------------- Status ------------------------------ */

export function statusMeta(status: string): { label: string; tone: Tone } {
  const s = APPLICATION_STATUSES.find((x) => x.value === status);
  return s ? { label: s.label, tone: s.tone as Tone } : { label: status, tone: "slate" };
}

export function StatusBadge({ status, className }: { status: string; className?: string }) {
  const m = statusMeta(status);
  return (
    <Badge tone={m.tone} dot className={className}>
      {m.label}
    </Badge>
  );
}

const DOC_TONE: Record<DocSummary["status"], Tone> = { issued: "emerald", draft: "slate", revoked: "rose" };
const DOC_STATUS_LABEL: Record<DocSummary["status"], string> = { issued: "Issued", draft: "Draft", revoked: "Revoked" };

export function docStatusLabel(doc: DocSummary) {
  return DOC_STATUS_LABEL[doc.status] || doc.status;
}
export function docStatusTone(doc: DocSummary): Tone {
  return DOC_TONE[doc.status] || "slate";
}

/** Compact chip for a document in table rows: icon, kind and status. */
export function DocChip({ kind, doc }: { kind: "offer" | "certificate"; doc: DocSummary | null }) {
  if (!doc) return null;
  const Icon = kind === "offer" ? FileText : Award;
  const tone = docStatusTone(doc);
  return (
    <span
      title={`${kind === "offer" ? "Offer letter" : "Certificate"} ${doc.certificateNumber} · ${docStatusLabel(doc)}`}
      className={cn(
        "inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-medium ring-1 ring-inset whitespace-nowrap",
        tone === "emerald" && "bg-emerald-50 text-emerald-700 ring-emerald-200/70",
        tone === "rose" && "bg-rose-50 text-rose-700 ring-rose-200/70 line-through decoration-rose-400/70",
        tone === "slate" && "bg-slate-100 text-slate-600 ring-slate-200/80"
      )}
    >
      <Icon size={12} aria-hidden />
      {kind === "offer" ? "Offer" : "Certificate"}
    </span>
  );
}

/* ------------------------------ Form data ---------------------------- */

export function humanizeKey(key: string) {
  const s = key.replace(/_/g, " ").trim();
  return s ? s[0].toUpperCase() + s.slice(1) : key;
}

export function displayValue(key: string, value: unknown, field?: FormField): string {
  if (value === null || value === undefined || value === "") return "—";
  const s = typeof value === "string" || typeof value === "number" || typeof value === "boolean" ? String(value) : JSON.stringify(value);
  if ((field?.type === "date" || key.includes("date")) && /^\d{4}-\d{2}-\d{2}$/.test(s)) return formatDate(s);
  return s;
}

export function stringValues(data: Record<string, unknown> | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(data || {})) {
    if (typeof v === "string" || typeof v === "number") out[k] = String(v);
  }
  return out;
}

/** One input for a program form field, using the field's label, type, options and help text. */
export function FormFieldInput({
  field,
  value,
  onChange,
  error,
  idPrefix = "app",
}: {
  field: FormField;
  value: string;
  onChange: (v: string) => void;
  error?: string;
  idPrefix?: string;
}) {
  const id = `${idPrefix}-${field.key}`;
  const common = { id, invalid: Boolean(error), placeholder: field.placeholder };
  let control: React.ReactNode;
  switch (field.type) {
    case "textarea":
      control = <Textarea {...common} value={value} onChange={(e) => onChange(e.target.value)} rows={3} />;
      break;
    case "select":
      control = (
        <Select id={id} invalid={Boolean(error)} value={value} onChange={(e) => onChange(e.target.value)}>
          <option value="">Choose…</option>
          {(field.options || []).map((o) => (
            <option key={o} value={o}>
              {o}
            </option>
          ))}
        </Select>
      );
      break;
    case "date":
      control = <DatePicker id={id} invalid={Boolean(error)} placeholder={field.placeholder || "Pick a date"} value={value} onChange={onChange} />;
      break;
    case "number":
      control = <Input {...common} inputMode="decimal" value={value} onChange={(e) => onChange(e.target.value)} />;
      break;
    case "email":
      control = <Input {...common} type="email" autoComplete="off" value={value} onChange={(e) => onChange(e.target.value)} />;
      break;
    case "phone":
      control = <Input {...common} type="tel" inputMode="tel" value={value} onChange={(e) => onChange(e.target.value)} />;
      break;
    default:
      control = <Input {...common} value={value} onChange={(e) => onChange(e.target.value)} />;
  }
  return (
    <Field label={field.label} htmlFor={id} required={field.required} error={error} hint={field.helpText}>
      {control}
    </Field>
  );
}
