/**
 * File/folder naming for certificate exports (ZIP). Shared by the browser export
 * and the server fallback so both produce the same structure.
 */

export type ExportGroupBy = "none" | "batch" | "college" | "date";

export interface ExportableCertificate {
  _id: string;
  certificateNumber: string;
  studentName: string;
  issuedAt?: string | Date;
  createdAt?: string | Date;
  recipientData?: Record<string, unknown>;
  batchName?: string;
}

export function safeFileSegment(value: unknown, fallback = "Untitled", maxLength = 80): string {
  const cleaned = String(value ?? "")
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[<>:"/\\|?*\u0000-\u001f]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^\.+|\.+$/g, "")
    .slice(0, maxLength)
    .trim();
  return cleaned || fallback;
}

export function certificateCollege(cert: ExportableCertificate): string {
  const d = cert.recipientData || {};
  return String(d.college_name || d.college || d.institution || d.school || "").trim();
}

function isoDay(value?: string | Date): string {
  if (!value) return "";
  const d = new Date(value);
  if (isNaN(d.getTime())) return "";
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function exportFolderFor(cert: ExportableCertificate, groupBy: ExportGroupBy): string {
  if (groupBy === "batch") return safeFileSegment(cert.batchName, "Single Issued");
  if (groupBy === "college") return safeFileSegment(certificateCollege(cert), "No College");
  if (groupBy === "date") return isoDay(cert.issuedAt || cert.createdAt) || "No Date";
  return "";
}

/** Build unique "folder/CERT-NO_Student Name.pdf" paths in the given order. */
export function buildExportPaths(
  certs: ExportableCertificate[],
  groupBy: ExportGroupBy,
  extension = "pdf"
): string[] {
  const used = new Set<string>();
  return certs.map((cert) => {
    const folder = exportFolderFor(cert, groupBy);
    const name = safeFileSegment(
      `${cert.certificateNumber || "Certificate"}_${String(cert.studentName || "").replace(/^Mr\.\/\s*Ms\.\s*/i, "")}`,
      cert._id
    );
    let path = folder ? `${folder}/${name}.${extension}` : `${name}.${extension}`;
    let n = 2;
    while (used.has(path.toLowerCase())) {
      path = folder ? `${folder}/${name} (${n}).${extension}` : `${name} (${n}).${extension}`;
      n++;
    }
    used.add(path.toLowerCase());
    return path;
  });
}
