import { formatStudentNameWithSalutation, plainStudentName } from "@/lib/recipient-data";
import { BRAND_BLUE, resolveVariables, RunStyle } from "@/lib/rich-text";
import type { CertificateElement } from "@/types/template";

/**
 * Text resolution for text/variable elements. Shared by the PDF engine, the
 * Excel preflight and the browser previews so they all show the same words.
 */

export function isStudentNameElement(el: CertificateElement): boolean {
  return el.id === "el_student_name" || el.variableKey === "student_name";
}

export function resolveElementMarkup(
  el: CertificateElement,
  data: Record<string, unknown>,
  fallback: (key: string) => string = () => ""
): string {
  // Derived key: the name without the "Mr./ Ms." the engine adds to student_name.
  if (data.student_name_plain === undefined || data.student_name_plain === "") {
    const source = data.student_name ?? data.name;
    if (source) data = { ...data, student_name_plain: plainStudentName(source) };
  }
  const isStudentName = isStudentNameElement(el);
  let markup = "";

  if (el.type === "variable" && el.variableKey) {
    if (el.variableKey === "program_text") {
      markup = String(data.program_text || el.content || "");
    } else {
      const val = data[el.variableKey];
      let rawVal = val !== undefined && val !== null && String(val).trim() !== "" ? String(val).trim() : "";
      if (!rawVal) rawVal = el.content && !el.content.includes("{{") ? el.content : fallback(el.variableKey);
      if (isStudentName && rawVal) {
        rawVal = formatStudentNameWithSalutation(rawVal);
      }
      // Recipient data is plain text: never interpret it as formatting tags
      markup = rawVal.replace(/</g, "‹").replace(/>/g, "›");
    }
  } else {
    markup = el.content || "";
    if (isStudentName && markup) {
      markup = formatStudentNameWithSalutation(markup);
    }
    // Clean up legacy spaced ribbon title
    if (markup.replace(/\s+/g, "") === "THISISTOCERTIFYTHAT") {
      markup = "THIS IS TO CERTIFY THAT";
    }
  }

  // Replace mustache variables e.g. {{college_name}}, {{start_date}}, {{certificate_number}}
  return resolveVariables(markup, data, fallback)
    .replace(/[ \t]+/g, " ")
    .replace(/,\s*,/g, ",")
    .replace(/,\s*\./g, ".")
    .trim();
}

export function elementBaseStyle(el: CertificateElement): RunStyle {
  const fontWeight = Number(el.style?.fontWeight) || 400;
  return {
    bold: fontWeight > 500,
    italic: el.style?.fontStyle === "italic",
    underline: el.style?.textDecoration === "underline",
    color: el.style?.color || (isStudentNameElement(el) ? BRAND_BLUE : "#000000"),
  };
}
