/**
 * Shared rules for program application forms: used by the form builder, the public
 * apply API and the dashboard. No server-only imports, so it is safe in client code.
 */
export type FormFieldType = "text" | "email" | "phone" | "number" | "date" | "select" | "textarea";

export interface FormField {
  key: string;
  label: string;
  type: FormFieldType;
  required: boolean;
  options?: string[];
  placeholder?: string;
  helpText?: string;
}

export const FIELD_TYPES: { value: FormFieldType; label: string }[] = [
  { value: "text", label: "Short text" },
  { value: "textarea", label: "Paragraph" },
  { value: "email", label: "Email" },
  { value: "phone", label: "Phone" },
  { value: "number", label: "Number" },
  { value: "date", label: "Date" },
  { value: "select", label: "Dropdown" },
];

export const PROGRAM_TYPES = [
  { value: "internship", label: "Internship" },
  { value: "course", label: "Course" },
  { value: "workshop", label: "Workshop" },
  { value: "training", label: "Training" },
  { value: "other", label: "Other" },
] as const;

export type ProgramType = (typeof PROGRAM_TYPES)[number]["value"];

/** Fields every form must have so documents always have a name and a contact. */
export const REQUIRED_KEYS = ["student_name", "email"] as const;

/** Keys the system fills in; a form can't collect them. */
export const RESERVED_KEYS = new Set([
  "certificate_number",
  "document_number",
  "institution_name",
  "issue_date",
  "program_text",
  "program_name",
  "program_type",
  "reference_no",
  "duration",
]);

export const FIELD_PRESETS: FormField[] = [
  { key: "student_name", label: "Full name", type: "text", required: true, placeholder: "As it should appear on documents" },
  { key: "email", label: "Email address", type: "email", required: true, placeholder: "you@example.com" },
  { key: "phone", label: "Mobile number", type: "phone", required: true, placeholder: "10-digit mobile number" },
  { key: "college_name", label: "College / University", type: "text", required: true },
  { key: "dept", label: "Department / Branch", type: "text", required: false },
  { key: "reg_no", label: "Registration / USN number", type: "text", required: false },
  { key: "start_date", label: "Preferred start date", type: "date", required: false },
  { key: "domain", label: "Domain of interest", type: "text", required: false },
  { key: "address", label: "Address", type: "textarea", required: false },
];

export function fieldKeyFromLabel(label: string): string {
  return String(label || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .replace(/^(\d)/, "f_$1")
    .slice(0, 40);
}

const KEY_RE = /^[a-z][a-z0-9_]{0,39}$/;
const TYPES = new Set(FIELD_TYPES.map((t) => t.value));

/** Validate and normalise a form definition. Throws an Error with a readable message. */
export function cleanFormFields(raw: unknown): FormField[] {
  if (!Array.isArray(raw)) throw new Error("Form fields must be a list");
  if (raw.length > 40) throw new Error("A form can have at most 40 fields");
  const seen = new Set<string>();
  const out: FormField[] = [];

  for (const item of raw) {
    const f = (item || {}) as Record<string, unknown>;
    const label = String(f.label || "").trim().slice(0, 120);
    const key = String(f.key || fieldKeyFromLabel(label)).trim().toLowerCase();
    if (!label) throw new Error("Every field needs a label");
    if (!KEY_RE.test(key)) throw new Error(`"${label}": key must start with a letter and use a–z, 0–9 or _`);
    if (RESERVED_KEYS.has(key)) throw new Error(`"${key}" is filled in automatically and can't be a form field`);
    if (seen.has(key)) throw new Error(`Two fields use the key "${key}"`);
    seen.add(key);

    const type = (TYPES.has(f.type as FormFieldType) ? f.type : "text") as FormFieldType;
    const options =
      type === "select"
        ? (Array.isArray(f.options) ? f.options : String(f.options || "").split(/\n|,/))
            .map((o) => String(o).trim().slice(0, 120))
            .filter(Boolean)
            .slice(0, 50)
        : undefined;
    if (type === "select" && (!options || options.length === 0)) {
      throw new Error(`"${label}" needs at least one option`);
    }

    out.push({
      key,
      label,
      type,
      required: REQUIRED_KEYS.includes(key as (typeof REQUIRED_KEYS)[number]) ? true : Boolean(f.required),
      options,
      placeholder: String(f.placeholder || "").trim().slice(0, 160) || undefined,
      helpText: String(f.helpText || "").trim().slice(0, 300) || undefined,
    });
  }

  for (const key of REQUIRED_KEYS) {
    if (!seen.has(key)) {
      const preset = FIELD_PRESETS.find((p) => p.key === key)!;
      out.unshift({ ...preset });
    }
  }
  return out;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/**
 * Validate a public submission against the form. Returns cleaned values plus a map of
 * field errors (empty when valid). Unknown keys are dropped.
 */
export function validateSubmission(fields: FormField[], raw: Record<string, unknown>) {
  const values: Record<string, string> = {};
  const errors: Record<string, string> = {};

  for (const f of fields) {
    const rawValue = raw?.[f.key];
    const v = (typeof rawValue === "string" || typeof rawValue === "number" ? String(rawValue) : "")
      .replace(/\s+/g, f.type === "textarea" ? " " : " ")
      .trim()
      .slice(0, f.type === "textarea" ? 2000 : 200);

    if (!v) {
      if (f.required) errors[f.key] = `${f.label} is required`;
      continue;
    }

    switch (f.type) {
      case "email":
        if (!EMAIL_RE.test(v)) errors[f.key] = "Enter a valid email address";
        else values[f.key] = v.toLowerCase();
        break;
      case "phone": {
        const digits = v.replace(/[^\d+]/g, "");
        if (digits.replace(/\D/g, "").length < 7 || digits.length > 16) errors[f.key] = "Enter a valid phone number";
        else values[f.key] = digits;
        break;
      }
      case "number":
        if (!/^-?\d+(\.\d+)?$/.test(v)) errors[f.key] = "Enter a number";
        else values[f.key] = v;
        break;
      case "date":
        if (!/^\d{4}-\d{2}-\d{2}$/.test(v) || Number.isNaN(Date.parse(v))) errors[f.key] = "Pick a valid date";
        else values[f.key] = v;
        break;
      case "select":
        if (!(f.options || []).includes(v)) errors[f.key] = "Choose one of the options";
        else values[f.key] = v;
        break;
      default:
        values[f.key] = v;
    }
  }
  return { values, errors, ok: Object.keys(errors).length === 0 };
}

export const APPLICATION_STATUSES = [
  { value: "submitted", label: "New", tone: "sky" },
  { value: "offer_issued", label: "Offer sent", tone: "indigo" },
  { value: "in_progress", label: "In progress", tone: "amber" },
  { value: "completed", label: "Completed", tone: "teal" },
  { value: "certified", label: "Certified", tone: "emerald" },
  { value: "rejected", label: "Rejected", tone: "rose" },
  { value: "withdrawn", label: "Withdrawn", tone: "slate" },
] as const;

export type ApplicationStatus = (typeof APPLICATION_STATUSES)[number]["value"];
