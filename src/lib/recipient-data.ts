import { formatCertificateDate } from "@/lib/format-date";

/** "Mr / Ms" style normalisation shared by client previews and the server. */
export function formatStudentNameWithSalutation(name: unknown): string {
  if (!name) return "";
  let str = String(name).trim();
  if (!str) return "";

  // Normalize any variation of Mr./ Ms. or Mr./Ms. or Mr / Ms
  if (/^mr\.?\s*\/\s*ms\.?\s+/i.test(str)) {
    return str.replace(/^mr\.?\s*\/\s*ms\.?\s+/i, "Mr./ Ms. ");
  }

  // If starts with single prefix like Mr., Ms., Mrs., or Miss, replace with Mr./ Ms.
  if (/^(mr\.?|ms\.?|mrs\.?|miss)\s+/i.test(str)) {
    str = str.replace(/^(mr\.?|ms\.?|mrs\.?|miss)\s+/i, "");
  }

  return `Mr./ Ms. ${str}`;
}

/** The bare name with any Mr./Ms. style prefix removed, e.g. for "Dear {{student_name_plain}},". */
export function plainStudentName(name: unknown): string {
  return String(name ?? "")
    .trim()
    .replace(/^mr\.?\s*\/\s*ms\.?\s+/i, "")
    .replace(/^(mr|ms|mrs|miss|dr)\.?\s+/i, "")
    .trim();
}

/** Turn an Excel header into a variable key: "College Name" -> "college_name". */
export function toVariableKey(header: string): string {
  return String(header)
    .trim()
    .toLowerCase()
    .replace(/[\s.\-/]+/g, "_")
    .replace(/[^a-z0-9_]/g, "")
    .replace(/_+/g, "_")
    .replace(/^_|_$/g, "");
}

const ALIASES: Record<string, string[]> = {
  student_name: ["student_name", "name", "student", "candidate_name", "candidate", "full_name", "intern_name"],
  college_name: ["college_name", "college", "institution", "institute", "college_institution", "school", "school_name", "university"],
  reg_no: ["reg_no", "regno", "registration_no", "registration_number", "roll_no", "usn", "prn"],
  start_date: ["start_date", "from_date", "start", "joining_date", "from"],
  end_date: ["end_date", "to_date", "end", "completion_date", "to"],
  domain: ["domain", "project_domain", "project", "internship_domain", "topic", "project_title"],
  dept: ["dept", "department", "branch", "stream"],
};

/**
 * Normalise one Excel row: snake_case keys, formatted dates and standard aliases,
 * so templates can use {{student_name}}, {{college_name}}, ... regardless of headers.
 * Original keys are kept as well.
 */
export function normalizeRecipientData(raw: Record<string, unknown>): Record<string, unknown> {
  const norm: Record<string, unknown> = { ...raw };
  
  // First pass: map exact keys and convert dates
  for (const [k, rawValue] of Object.entries(raw || {})) {
    const v = typeof rawValue === "string" ? rawValue.trim() : rawValue;
    const cleanKey = toVariableKey(k);
    if (!cleanKey) continue;
    // A key that is already in canonical form wins: a stale variant (e.g. "STUDENT_NAME"
    // left from the original import) must not overwrite a freshly edited "student_name".
    if (cleanKey !== k && Object.prototype.hasOwnProperty.call(raw, cleanKey) &&
        raw[cleanKey] !== undefined && raw[cleanKey] !== null && String(raw[cleanKey]).trim() !== "") continue;
    norm[cleanKey] =cleanKey.includes("date") ? formatCertificateDate(v) : v;
  }

  // Second pass: apply targets from aliases (exact keys have highest priority)
  for (const [target, aliases] of Object.entries(ALIASES)) {
    // 1. Check if canonical target already exists in raw
    let foundValue: unknown = undefined;
    for (const alias of aliases) {
      if (norm[alias] !== undefined && norm[alias] !== null && String(norm[alias]).trim() !== "") {
        foundValue = norm[alias];
        break; // first alias in array has priority (target is always first in aliases list!)
      }
    }

    if (foundValue !== undefined && String(foundValue).trim() !== "") {
      const formatted = target === "student_name"
        ? formatStudentNameWithSalutation(foundValue)
        : target.includes("date")
        ? formatCertificateDate(foundValue)
        : foundValue;

      norm[target] = formatted;

      // Keep alias keys in sync so templates referencing uppercase or alternate header names get updated
      for (const alias of aliases) {
        norm[alias] = formatted;
        norm[alias.toUpperCase()] = formatted;
        norm[alias.replace(/_/g, " ").toUpperCase()] = formatted;
      }
    }
  }

  return norm;
}
