import { NextResponse } from "next/server";
import { PDFDocument } from "pdf-lib";
import { CertificateSetup, Template } from "@/models";
import {
  embedStandardFonts,
  formatStudentNameWithSalutation,
  layoutTextElement,
  normalizeEngineData,
} from "@/services/certificate-engine";
import { normalizeRecipientData } from "@/lib/recipient-data";
import { extractVariableKeys } from "@/lib/rich-text";
import { CertificateElement } from "@/types/template";
import { apiError, isValidObjectId, requireSession } from "@/lib/tenant";

type RowStatus = "ready" | "wrapped" | "font_reduced" | "overflow_error";

const STATUS_RANK: Record<RowStatus, number> = { ready: 0, wrapped: 1, font_reduced: 2, overflow_error: 3 };

export async function POST(req: Request) {
  try {
    const session = await requireSession(req, { roles: ["super_admin", "admin", "staff"] });
    const institutionId = session.institutionId;

    const { setupId, rows } = await req.json().catch(() => ({}));
    if (!isValidObjectId(setupId) || !Array.isArray(rows)) {
      return NextResponse.json({ error: "setupId and rows array required" }, { status: 400 });
    }
    if (rows.length > 5000) {
      return NextResponse.json({ error: "Upload at most 5,000 rows at a time" }, { status: 413 });
    }

    const setup = await CertificateSetup.findOne({ _id: setupId, institutionId });
    if (!setup) return NextResponse.json({ error: "Setup not found" }, { status: 404 });

    const template = await Template.findOne({ _id: setup.templateId, institutionId });
    if (!template) {
      return NextResponse.json(
        { error: "This program's template is missing. Pick a template for it on the Programs page." },
        { status: 404 }
      );
    }

    const elements = ((template.elements || []) as CertificateElement[]).filter(
      (el) => !el.hidden && (el.type === "text" || el.type === "variable")
    );

    // Variables the template actually needs, so missing Excel columns are reported per row
    const requiredKeys = new Set<string>();
    for (const el of elements) {
      if (el.type === "variable" && el.variableKey && el.variableKey !== "program_text") requiredKeys.add(el.variableKey);
      for (const key of extractVariableKeys(el.content || "")) requiredKeys.add(key);
      if (el.variableKey === "program_text") {
        for (const key of extractVariableKeys(String(setup.programText || ""))) requiredKeys.add(key);
      }
    }
    requiredKeys.delete("certificate_number");
    requiredKeys.delete("issue_date");
    // Derived from student_name, never its own Excel column
    if (requiredKeys.delete("student_name_plain")) requiredKeys.add("student_name");

    // Same fonts and layout rules as the real renderer
    const measureDoc = await PDFDocument.create();
    const pdfFonts = await embedStandardFonts(measureDoc);

    const summary = { total: rows.length, ready: 0, wrapped: 0, fontReduced: 0, errors: 0 };

    const rowResults = rows.map((rawRow: Record<string, unknown>, index: number) => {
      let rowStatus: RowStatus = "ready";
      const data = normalizeRecipientData(rawRow || {});
      const engineData = normalizeEngineData({ ...data, program_text: setup.programText }, "CERT-0000-000000");
      const elementDiagnostics = [];

      for (const el of elements) {
        const { markup, fit } = layoutTextElement(el, engineData, pdfFonts);
        const actionTaken: RowStatus = fit.overflow
          ? "overflow_error"
          : fit.shrunk
            ? "font_reduced"
            : fit.wrapped
              ? "wrapped"
              : "ready";

        elementDiagnostics.push({
          id: el.id,
          variableKey: el.variableKey,
          text: markup,
          fit: {
            finalFontSize: fit.fontSize,
            lines: fit.lines.map((l) => l.map((f) => f.text).join("")),
            hasOverflow: fit.overflow,
            actionTaken: actionTaken === "ready" ? "none" : actionTaken === "overflow_error" ? "error" : actionTaken,
          },
        });

        // Static decoration text cannot change per row: don't flag the row for it
        const isDynamic = el.type === "variable" || (el.content || "").includes("{{");
        if (isDynamic && STATUS_RANK[actionTaken] > STATUS_RANK[rowStatus]) rowStatus = actionTaken;
      }

      const missingFields = [...requiredKeys].filter((key) => {
        const v = data[key];
        return v === undefined || v === null || String(v).trim() === "";
      });

      if (rowStatus === "ready") summary.ready++;
      else if (rowStatus === "wrapped") summary.wrapped++;
      else if (rowStatus === "font_reduced") summary.fontReduced++;
      else summary.errors++;

      return {
        rowNumber: index + 1,
        studentName: formatStudentNameWithSalutation(data.student_name || data.name || `Row ${index + 1}`),
        regNo: String(data.reg_no || ""),
        collegeName: String(data.college_name || ""),
        dept: String(data.dept || ""),
        domain: String(data.domain || ""),
        startDate: String(data.start_date || ""),
        endDate: String(data.end_date || ""),
        data,
        status: rowStatus,
        missingFields,
        diagnostics: elementDiagnostics,
      };
    });

    return NextResponse.json({ success: true, summary, rows: rowResults });
  } catch (err: unknown) {
    return apiError(err, "Preflight check failed");
  }
}
