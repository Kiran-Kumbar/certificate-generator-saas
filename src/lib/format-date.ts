/**
 * Safe shared date formatter for certificates across Client & Server
 */

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

const MONTH_NAMES: Record<string, number> = {
  jan: 0, january: 0,
  feb: 1, february: 1,
  mar: 2, march: 2,
  apr: 3, april: 3,
  may: 4,
  jun: 5, june: 5,
  jul: 6, july: 6,
  aug: 7, august: 7,
  sep: 8, sept: 8, september: 8,
  oct: 9, october: 9,
  nov: 10, november: 10,
  dec: 11, december: 11,
};

export function parseDateComponents(val: unknown): { year: number; month: number; day: number } | null {
  if (!val) return null;
  if (val instanceof Date && !isNaN(val.getTime())) {
    return { year: val.getFullYear(), month: val.getMonth(), day: val.getDate() };
  }
  if (typeof val === "number" && val > 20000 && val < 60000) {
    const d = new Date(Math.round((val - 25569) * 86400 * 1000));
    return { year: d.getUTCFullYear(), month: d.getUTCMonth(), day: d.getUTCDate() };
  }
  if (typeof val === "string") {
    const trimmed = val.trim();
    if (!trimmed) return null;
    if (/^\d{5}(\.\d+)?$/.test(trimmed)) {
      const serial = Number(trimmed);
      if (serial > 20000 && serial < 60000) return parseDateComponents(Math.floor(serial));
    }
    // YYYY-MM-DD or YYYY/MM/DD
    const isoMatch = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/.exec(trimmed);
    if (isoMatch) {
      return { year: parseInt(isoMatch[1], 10), month: parseInt(isoMatch[2], 10) - 1, day: parseInt(isoMatch[3], 10) };
    }
    // DD-MMM-YYYY or DD MMM YYYY
    const dMonYMatch = /^(\d{1,2})[-/ ]([A-Za-z]{3,9})[-/ ](\d{4})$/.exec(trimmed);
    if (dMonYMatch) {
      const mIdx = MONTH_NAMES[dMonYMatch[2].toLowerCase()];
      if (mIdx !== undefined) {
        return { year: parseInt(dMonYMatch[3], 10), month: mIdx, day: parseInt(dMonYMatch[1], 10) };
      }
    }
    // MMM DD, YYYY or MMM DD YYYY
    const monDYMatch = /^([A-Za-z]{3,9})[-/ ](\d{1,2})[,\s]+(\d{4})$/.exec(trimmed);
    if (monDYMatch) {
      const mIdx = MONTH_NAMES[monDYMatch[1].toLowerCase()];
      if (mIdx !== undefined) {
        return { year: parseInt(monDYMatch[3], 10), month: mIdx, day: parseInt(monDYMatch[2], 10) };
      }
    }
    // Slash or dash: either DD/MM/YYYY or MM/DD/YYYY
    const slashMatch = /^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/.exec(trimmed);
    if (slashMatch) {
      const p1 = parseInt(slashMatch[1], 10);
      const p2 = parseInt(slashMatch[2], 10);
      const year = parseInt(slashMatch[3], 10);
      if (p1 > 12 && p2 <= 12) {
        // Must be DD-MM-YYYY
        return { year, month: p2 - 1, day: p1 };
      }
      if (p1 <= 12 && p2 > 12) {
        // Must be MM-DD-YYYY
        return { year, month: p1 - 1, day: p2 };
      }
      // Ambiguous: default to DD-MM-YYYY (standard certificate format)
      return { year, month: p2 - 1, day: p1 };
    }
    const parsed = new Date(trimmed);
    if (!isNaN(parsed.getTime())) {
      return { year: parsed.getFullYear(), month: parsed.getMonth(), day: parsed.getDate() };
    }
  }
  return null;
}

/** Format into official certificate display format: DD-MMM-YYYY (e.g. 01-Aug-2026) */
export function formatCertificateDate(val: unknown): string {
  const comp = parseDateComponents(val);
  if (!comp) return typeof val === "string" ? val.trim() : "";
  const d = String(comp.day).padStart(2, "0");
  const m = MONTHS[comp.month] || "Jan";
  return `${d}-${m}-${comp.year}`;
}

/** Convert any date value into YYYY-MM-DD for HTML <input type="date"> value binding */
export function toDateInputValue(val: unknown): string {
  const comp = parseDateComponents(val);
  if (!comp) return "";
  const d = String(comp.day).padStart(2, "0");
  const m = String(comp.month + 1).padStart(2, "0");
  return `${comp.year}-${m}-${d}`;
}
