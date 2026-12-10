import { PDFDocument, PDFFont, rgb, StandardFonts } from "pdf-lib";
import { createCanvas, loadImage, registerFont } from "canvas";
import QRCode from "qrcode";
import crypto from "crypto";
import fs from "fs";
import path from "path";
import sharp from "sharp";

import { registerBundledFonts } from "./fonts";
export { registerBundledFonts };
import { CertificateElement, CertificateRenderResult, ElementLayoutResult } from "@/types/template";
import {
  FitResult,
  RunStyle,
  fitRichText,
  paragraphIsBlank,
  parseRichText,
  splitParagraphs,
  stripRichText,
} from "@/lib/rich-text";
import { elementBaseStyle, resolveElementMarkup } from "@/lib/element-markup";

function parseColorToRgb(hexColor?: string) {
  if (!hexColor || !hexColor.startsWith("#")) return rgb(0, 0, 0);
  let hex = hexColor.replace("#", "");
  if (hex.length === 3) {
    hex = hex.split("").map((c) => c + c).join("");
  }
  if (hex.length !== 6) return rgb(0, 0, 0);
  const r = parseInt(hex.substring(0, 2), 16) / 255;
  const g = parseInt(hex.substring(2, 4), 16) / 255;
  const b = parseInt(hex.substring(4, 6), 16) / 255;
  return rgb(r, g, b);
}

import { formatCertificateDate } from "@/lib/format-date";
export { formatCertificateDate };

import { formatStudentNameWithSalutation } from "@/lib/recipient-data";
export { formatStudentNameWithSalutation };

type FontKind = "times" | "courier" | "helvetica";

function resolveFontKind(fontFamily: string): FontKind {
  const lower = fontFamily.toLowerCase();
  if (lower.includes("courier") || lower.includes("mono")) return "courier";
  if (
    lower.includes("times") ||
    (lower.includes("serif") && !lower.includes("sans")) ||
    lower.includes("georgia") ||
    lower.includes("playfair") ||
    lower.includes("garamond") ||
    lower.includes("tinos")
  ) {
    return "times";
  }
  return "helvetica";
}

function canvasFamilyFor(fontFamily: string, kind: FontKind): string {
  if (kind === "courier") return "Courier, monospace";
  if (kind === "times") {
    return fontFamily.toLowerCase().includes("playfair")
      ? '"Playfair Display", "Times New Roman", serif'
      : '"Times New Roman", serif';
  }
  return '"Open Sans", sans-serif';
}

// Characters the PDF standard fonts (WinAnsi encoding) can draw beyond Latin-1
const WIN_ANSI_EXTRAS = new Set(Array.from("€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ"));

/**
 * Width of text as drawText actually paints it. pdf-lib's widthOfTextAtSize applies
 * kerning but drawText does not, so summing per character keeps the next run from
 * overlapping (e.g. "offer with <b>Name</b>" losing its space).
 */
function drawnWidth(font: PDFFont, text: string, size: number): number {
  let width = 0;
  for (const ch of text) width += font.widthOfTextAtSize(ch, size);
  return width;
}

/** Make text drawable with the PDF standard fonts without throwing. */
function toPdfSafeText(text: string): string {
  const replaced = text
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/[–—]/g, "-")
    .replace(/[  -​ ]/g, " ")
    .replace(/[\t\r\n]/g, " ");
  let out = "";
  for (const ch of replaced) {
    const code = ch.codePointAt(0) || 0;
    if ((code >= 0x20 && code <= 0x7e) || (code >= 0xa0 && code <= 0xff) || WIN_ANSI_EXTRAS.has(ch)) {
      out += ch;
      continue;
    }
    const base = ch.normalize("NFKD").replace(/[̀-ͯ]/g, "");
    if (base && Array.from(base).every((c) => {
      const cc = c.codePointAt(0) || 0;
      return (cc >= 0x20 && cc <= 0x7e) || (cc >= 0xa0 && cc <= 0xff);
    })) {
      out += base;
    }
  }
  return out;
}

export type PdfFontSet = Record<FontKind, { regular: PDFFont; bold: PDFFont; italic: PDFFont; boldItalic: PDFFont }>;

/** Embed the 12 standard PDF fonts used for text layout and rendering. */
export async function embedStandardFonts(pdfDoc: PDFDocument): Promise<PdfFontSet> {
  const [h, hb, hi, hbi, t, tb, ti, tbi, c, cb, ci, cbi] = await Promise.all([
    pdfDoc.embedFont(StandardFonts.Helvetica),
    pdfDoc.embedFont(StandardFonts.HelveticaBold),
    pdfDoc.embedFont(StandardFonts.HelveticaOblique),
    pdfDoc.embedFont(StandardFonts.HelveticaBoldOblique),
    pdfDoc.embedFont(StandardFonts.TimesRoman),
    pdfDoc.embedFont(StandardFonts.TimesRomanBold),
    pdfDoc.embedFont(StandardFonts.TimesRomanItalic),
    pdfDoc.embedFont(StandardFonts.TimesRomanBoldItalic),
    pdfDoc.embedFont(StandardFonts.Courier),
    pdfDoc.embedFont(StandardFonts.CourierBold),
    pdfDoc.embedFont(StandardFonts.CourierOblique),
    pdfDoc.embedFont(StandardFonts.CourierBoldOblique),
  ]);
  return {
    helvetica: { regular: h, bold: hb, italic: hi, boldItalic: hbi },
    times: { regular: t, bold: tb, italic: ti, boldItalic: tbi },
    courier: { regular: c, bold: cb, italic: ci, boldItalic: cbi },
  };
}

/** Format dates and apply alias fallbacks so every {{variable}} resolves. */
export function normalizeEngineData(
  data: Record<string, unknown> | undefined,
  certificateNumber?: string
): Record<string, unknown> {
  const normalizedData: Record<string, unknown> = { ...(data || {}) };
  for (const [k, v] of Object.entries(data || {})) {
    if (k.toLowerCase().includes("date")) {
      normalizedData[k] = formatCertificateDate(v);
    }
  }

  if (normalizedData.student_name) {
    normalizedData.student_name = formatStudentNameWithSalutation(normalizedData.student_name);
  } else if (normalizedData.name) {
    normalizedData.student_name = formatStudentNameWithSalutation(normalizedData.name);
  }
  if (!normalizedData.college_name && normalizedData.college) {
    normalizedData.college_name = normalizedData.college;
  }
  if (!normalizedData.reg_no && normalizedData.registration_no) {
    normalizedData.reg_no = normalizedData.registration_no;
  }
  if (!normalizedData.domain && (normalizedData.project_domain || normalizedData.project)) {
    normalizedData.domain = normalizedData.project_domain || normalizedData.project;
  }
  if (!normalizedData.dept && normalizedData.department) {
    normalizedData.dept = normalizedData.department;
  }
  if (!normalizedData.certificate_number && certificateNumber) {
    normalizedData.certificate_number = certificateNumber;
  }
  if (!normalizedData.issue_date) {
    if (normalizedData.date) {
      normalizedData.issue_date = formatCertificateDate(normalizedData.date);
    } else if (normalizedData.issuedAt) {
      normalizedData.issue_date = formatCertificateDate(normalizedData.issuedAt);
    } else {
      normalizedData.issue_date = formatCertificateDate(new Date().toISOString().slice(0, 10));
    }
  }
  if (!normalizedData.date) {
    normalizedData.date = normalizedData.issue_date;
  }
  return normalizedData;
}

export interface TextElementLayout {
  markup: string;
  fit: FitResult;
  lineHeightMultiplier: number;
  canvasFamily: string;
  pdfFontFor: (s: RunStyle) => PDFFont;
}

/**
 * Resolve a text/variable element's content for one recipient and fit it into its box.
 * Shared by the renderer and the Excel preflight so both agree on wrapping and shrinking.
 */
export function layoutTextElement(
  el: CertificateElement,
  normalizedData: Record<string, unknown>,
  pdfFonts: PdfFontSet
): TextElementLayout {
  const { position } = el;
  const markup = resolveElementMarkup(el, normalizedData);

  const fontSize = el.style?.fontSize || 24;
  const fontFamily = el.style?.fontFamily || "Helvetica";
  const familyKind = resolveFontKind(fontFamily);
  const baseStyle = elementBaseStyle(el);

  const runs = parseRichText(markup, baseStyle);

  const pdfFontFor = (s: RunStyle) => {
    const set = pdfFonts[familyKind];
    if (s.bold && s.italic) return set.boldItalic;
    if (s.bold) return set.bold;
    if (s.italic) return set.italic;
    return set.regular;
  };
  const measure = (text: string, s: RunStyle, size: number) =>
    pdfFontFor(s).widthOfTextAtSize(toPdfSafeText(text), size);

  const sf = el.smartFit;
  const autoShrink = sf?.enabled !== false;
  const wordWrap = sf?.wordWrap ?? true;
  const minFontSize = Math.min(fontSize, sf?.minFontSize || Math.max(8, Math.round(fontSize * 0.6)));
  const lineHeightMultiplier = typeof el.style?.lineHeight === "number" ? el.style.lineHeight : 1.45;
  const fitOptions = {
    fontSize,
    minFontSize,
    maxWidth: position.width,
    maxHeight: position.height || 0,
    lineHeight: lineHeightMultiplier,
    maxLines: sf?.maxLines && sf.maxLines > 0 ? sf.maxLines : Infinity,
    wordWrap,
    autoShrink,
  };

  // Text with designed line breaks: prefer a gentle shrink that keeps the
  // author's line breaks, and only re-wrap when that is not enough.
  const paragraphCount = splitParagraphs(runs).filter((p) => !paragraphIsBlank(p)).length;
  let fit: FitResult | null = null;
  if (paragraphCount > 1 && autoShrink) {
    const keepBreaks = fitRichText(runs, measure, {
      ...fitOptions,
      wordWrap: false,
      minFontSize: Math.max(minFontSize, fontSize * 0.88),
    });
    if (!keepBreaks.overflow) fit = keepBreaks;
  }
  if (!fit) fit = fitRichText(runs, measure, fitOptions);

  return {
    markup,
    fit,
    lineHeightMultiplier,
    canvasFamily: canvasFamilyFor(fontFamily, familyKind),
    pdfFontFor,
  };
}

export interface GenerateEngineOptions {
  backgroundUrl: string;
  elements: CertificateElement[];
  data: Record<string, unknown>;
  certificateNumber: string;
  width?: number;  // Default: 841.89 pt
  height?: number; // Default: 595.28 pt
  baseUrl?: string; // App base URL for QR code verification link
  verificationToken?: string; // Existing token if regenerating or editing
}

export const OFFICIAL_APP_URL = "https://smc.onqeva.in";

export function getAppBaseUrl(req?: Request, customUrl?: string): string {
  if (customUrl && typeof customUrl === "string") {
    const clean = customUrl.replace(/[\r\n\t\s]+/g, "").replace(/\/+$/, "");
    if (
      clean &&
      !clean.includes("localhost") &&
      !clean.includes("127.0.0.1") &&
      !clean.includes("vercel.app")
    ) {
      return clean;
    }
  }

  const envUrl = process.env.NEXT_PUBLIC_APP_URL?.replace(/[\r\n\t\s]+/g, "").replace(/\/+$/, "");
  if (
    envUrl &&
    !envUrl.includes("localhost") &&
    !envUrl.includes("127.0.0.1") &&
    !envUrl.includes("vercel.app")
  ) {
    return envUrl;
  }

  if (req) {
    try {
      const proto = req.headers.get("x-forwarded-proto") || "https";
      const host = req.headers.get("x-forwarded-host") || req.headers.get("host");
      if (
        host &&
        !host.includes("localhost") &&
        !host.includes("127.0.0.1") &&
        !host.includes("vercel.app")
      ) {
        const cleanHost = host.replace(/[\r\n\t\s]+/g, "");
        return `${proto}://${cleanHost}`.replace(/\/+$/, "");
      }
    } catch {
      // ignore
    }
  }

  return OFFICIAL_APP_URL;
}

export async function generateCertificateEngine(
  options: GenerateEngineOptions
): Promise<CertificateRenderResult> {
  const docWidth = options.width || 841.89;
  const docHeight = options.height || 595.28;

  // 1. Generate or reuse Opaque Verification Secret & Token Hash
  const verificationToken = (options.verificationToken || crypto.randomBytes(16).toString("hex"))
    .trim()
    .replace(/[\r\n\t\s]+/g, "");
  const verificationCodeHash = crypto.createHash("sha256").update(verificationToken).digest("hex");

  // 2. Render Clean, Single-Line QR Code Buffer (Guaranteed no embedded newlines or spaces)
  const cleanBaseUrl = getAppBaseUrl(undefined, options.baseUrl);
  const verifyUrl = `${cleanBaseUrl}/verify/${verificationToken}`;
  const qrBuffer = await QRCode.toBuffer(verifyUrl, {
    margin: 1,
    width: 260,
    errorCorrectionLevel: "M",
  });

  // Register bundled fonts (no-op after first call)
  registerBundledFonts();

  // 3. Prepare Canvas (for PNG raster rendering)
  const canvas = createCanvas(docWidth, docHeight);
  const ctx = canvas.getContext("2d");

  // Load Background Image
  if (options.backgroundUrl) {
    try {
      let bgSource: string | Buffer = options.backgroundUrl;
      if (options.backgroundUrl.startsWith("/")) {
        const local = path.join(process.cwd(), "public", options.backgroundUrl.replace(/^\//, ""));
        if (fs.existsSync(local)) {
          bgSource = local;
        } else {
          bgSource = `${cleanBaseUrl}${options.backgroundUrl}`;
        }
      }
      const bgImg = await loadImage(bgSource);
      ctx.drawImage(bgImg, 0, 0, docWidth, docHeight);
    } catch (e) {
      console.warn("Failed to load background image for PNG rendering:", e);
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, docWidth, docHeight);
    }
  } else {
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, docWidth, docHeight);
  }

  // 4. Prepare pdf-lib (for vector PDF rendering)
  const pdfDoc = await PDFDocument.create();
  const page = pdfDoc.addPage([docWidth, docHeight]);
  const pdfFonts = await embedStandardFonts(pdfDoc);

  if (options.backgroundUrl) {
    try {
      let bgBytes: Buffer | Uint8Array | null = null;
      if (options.backgroundUrl.startsWith("data:")) {
        const base64Data = options.backgroundUrl.split(",")[1];
        bgBytes = Buffer.from(base64Data, "base64");
      } else if (options.backgroundUrl.startsWith("/")) {
        const localPath = path.join(process.cwd(), "public", options.backgroundUrl.replace(/^\//, ""));
        if (fs.existsSync(localPath)) {
          bgBytes = fs.readFileSync(localPath);
        } else {
          const remoteUrl = `${cleanBaseUrl}${options.backgroundUrl}`;
          const res = await fetch(remoteUrl);
          if (res.ok) {
            bgBytes = Buffer.from(await res.arrayBuffer());
          }
        }
      } else {
        const res = await fetch(options.backgroundUrl);
        if (res.ok) {
          bgBytes = Buffer.from(await res.arrayBuffer());
        }
      }

      if (bgBytes && bgBytes.length > 0) {
        // Optimize background for PDF embedding using studio-grade 4:4:4 chroma JPEG compression to cut PDF size by ~50%
        let embeddedBg;
        try {
          const optBgBytes = await sharp(bgBytes)
            .jpeg({ quality: 92, chromaSubsampling: "4:4:4" })
            .toBuffer();
          embeddedBg = await pdfDoc.embedJpg(optBgBytes);
        } catch {
          const isPng = bgBytes[0] === 0x89 && bgBytes[1] === 0x50;
          embeddedBg = isPng ? await pdfDoc.embedPng(bgBytes) : await pdfDoc.embedJpg(bgBytes);
        }

        page.drawImage(embeddedBg, {
          x: 0,
          y: 0,
          width: docWidth,
          height: docHeight,
        });
      }
    } catch (e) {
      console.warn("Failed to embed PDF background image:", e);
    }
  }

  // Fallback: If template elements array is empty, inject default elements for student name, course, and QR token
  let renderElements = options.elements && options.elements.length > 0 ? options.elements : [];

  if (renderElements.length === 0) {
    renderElements = [
      {
        id: "default_student_name",
        type: "variable",
        variableKey: "student_name",
        position: { x: 120, y: 220, width: 601, height: 40 },
        style: { fontSize: 26, fontFamily: "Helvetica", fontWeight: 700, textAlign: "center", color: "#1e1b4b" },
        smartFit: { enabled: true, maxLines: 2, minFontSize: 16, wordWrap: true },
      },
      {
        id: "default_program_text",
        type: "variable",
        variableKey: "program_text",
        position: { x: 100, y: 270, width: 641, height: 160 },
        style: { fontSize: 13, fontFamily: "Helvetica", fontWeight: 400, textAlign: "center", color: "#334155" },
        smartFit: { enabled: true, maxLines: 8, minFontSize: 9, wordWrap: true },
      },
      {
        id: "default_qr",
        type: "qr",
        position: { x: 380, y: 440, width: 75, height: 75 },
      },
    ];
  }

  const elementLayouts: ElementLayoutResult[] = [];
  let hasOverflow = false;

  // 5. Process Elements Pipeline
  const normalizedData = normalizeEngineData(options.data, options.certificateNumber);

  // Note: dept and college_name are kept separate — each resolves via its own {{}} placeholder

  for (const el of renderElements) {
    if (el.hidden) continue;
    const { position } = el;

    if (el.type === "text" || el.type === "variable") {
      const { markup, fit, lineHeightMultiplier, canvasFamily, pdfFontFor } = layoutTextElement(el, normalizedData, pdfFonts);

      if (fit.overflow) hasOverflow = true;
      const finalFontSize = fit.fontSize;
      const linesToRender = fit.lines;

      elementLayouts.push({
        id: el.id,
        resolvedContent: stripRichText(markup),
        fontSize: finalFontSize,
        lines: linesToRender.map((l) => l.map((f) => f.text).join("")),
        overflow: fit.overflow,
        actionTaken: fit.shrunk ? "font_reduced" : fit.wrapped ? "wrapped" : "none",
      });

      if (linesToRender.length === 0) continue;

      const lineHeight = finalFontSize * lineHeightMultiplier;

      // Calculate baseline offset to align with bounding box and match CSS flex centering in preview
      let firstLineBaseline: number;
      if (linesToRender.length === 1 && position.height && position.height > finalFontSize) {
        // Single line vertically centered in bounding box (matches CSS flex justify-center)
        const boxCenterY = position.y + position.height / 2;
        firstLineBaseline = boxCenterY + finalFontSize * 0.35;
      } else if (linesToRender.length > 1 && position.height && position.height >= linesToRender.length * lineHeight) {
        // Multi-line vertically centered in bounding box
        const totalTextHeight = (linesToRender.length - 1) * lineHeight + finalFontSize;
        const boxTop = position.y + (position.height - totalTextHeight) / 2;
        firstLineBaseline = boxTop + finalFontSize * 0.78;
      } else {
        // Top-aligned within bounding box: baseline starts at position.y + fontAscent
        firstLineBaseline = position.y + finalFontSize * 0.82;
      }

      const alignStart = (lineWidth: number) => {
        if (el.style?.textAlign === "center") return position.x + (position.width - lineWidth) / 2;
        if (el.style?.textAlign === "right") return position.x + position.width - lineWidth;
        return position.x;
      };

      const canvasFontFor = (s: RunStyle) =>
        `${s.italic ? "italic " : ""}${s.bold ? "bold" : "normal"} ${finalFontSize}px ${canvasFamily}`;

      linesToRender.forEach((line, index) => {
        if (line.length === 0) return;
        const baseline = firstLineBaseline + index * lineHeight;

        // Render to Canvas (PNG)
        const canvasFrags = line.map((frag) => {
          const font = canvasFontFor(frag);
          ctx.font = font;
          return { ...frag, font, width: ctx.measureText(frag.text).width };
        });
        let currX = alignStart(canvasFrags.reduce((s, f) => s + f.width, 0));
        for (const frag of canvasFrags) {
          ctx.font = frag.font;
          ctx.fillStyle = frag.color;
          ctx.fillText(frag.text, currX, baseline);
          if (frag.underline && frag.text.trim()) {
            ctx.beginPath();
            ctx.lineWidth = Math.max(1, finalFontSize * 0.07);
            ctx.strokeStyle = frag.color;
            ctx.moveTo(currX, baseline + 2);
            ctx.lineTo(currX + frag.width, baseline + 2);
            ctx.stroke();
          }
          currX += frag.width;
        }

        // Render to PDF (vector)
        const pdfFrags = line.map((frag) => {
          const font = pdfFontFor(frag);
          const cleanText = toPdfSafeText(frag.text);
          return { ...frag, font, cleanText, width: drawnWidth(font, cleanText, finalFontSize) };
        });
        let pdfX = alignStart(pdfFrags.reduce((s, f) => s + f.width, 0));
        const pdfY = docHeight - baseline;
        for (const frag of pdfFrags) {
          if (frag.cleanText) {
            page.drawText(frag.cleanText, {
              x: pdfX,
              y: pdfY,
              size: finalFontSize,
              font: frag.font,
              color: parseColorToRgb(frag.color),
            });
          }
          if (frag.underline && frag.cleanText.trim()) {
            page.drawLine({
              start: { x: pdfX, y: pdfY - 2 },
              end: { x: pdfX + frag.width, y: pdfY - 2 },
              thickness: Math.max(0.75, finalFontSize * 0.06),
              color: parseColorToRgb(frag.color),
            });
          }
          pdfX += frag.width;
        }
      });
    } else if (el.type === "line") {
      const shapeType = el.style?.shapeType || "line";
      const lineColor = el.style?.color || el.style?.borderColor || "#c59b27";
      const lineWidth = el.style?.borderWidth || 1.5;
      const rgbColor = parseColorToRgb(lineColor);
      const startX = position.x;
      const endX = position.x + position.width;
      const centerY = position.y + position.height / 2;

      // Canvas rendering
      ctx.save();
      ctx.strokeStyle = lineColor;
      ctx.lineWidth = lineWidth;
      if (shapeType === "dashed-line") ctx.setLineDash([6, 4]);
      else if (shapeType === "dotted-line") ctx.setLineDash([2, 3]);

      if (shapeType === "double-line") {
        ctx.beginPath();
        ctx.moveTo(startX, centerY - 2);
        ctx.lineTo(endX, centerY - 2);
        ctx.moveTo(startX, centerY + 2);
        ctx.lineTo(endX, centerY + 2);
        ctx.stroke();
      } else if (shapeType === "gold-divider") {
        // Line with center decorative diamond
        const midX = startX + position.width / 2;
        ctx.beginPath();
        ctx.moveTo(startX, centerY);
        ctx.lineTo(midX - 12, centerY);
        ctx.moveTo(midX + 12, centerY);
        ctx.lineTo(endX, centerY);
        ctx.stroke();

        // Draw diamond
        ctx.fillStyle = lineColor;
        ctx.beginPath();
        ctx.moveTo(midX, centerY - 4);
        ctx.lineTo(midX + 6, centerY);
        ctx.moveTo(midX + 6, centerY);
        ctx.lineTo(midX, centerY + 4);
        ctx.lineTo(midX - 6, centerY);
        ctx.closePath();
        ctx.fill();
      } else {
        ctx.beginPath();
        ctx.moveTo(startX, centerY);
        ctx.lineTo(endX, centerY);
        ctx.stroke();
      }
      ctx.restore();

      // PDF rendering
      const pdfY = docHeight - centerY;
      if (shapeType === "double-line") {
        page.drawLine({ start: { x: startX, y: pdfY + 2 }, end: { x: endX, y: pdfY + 2 }, thickness: lineWidth, color: rgbColor });
        page.drawLine({ start: { x: startX, y: pdfY - 2 }, end: { x: endX, y: pdfY - 2 }, thickness: lineWidth, color: rgbColor });
      } else if (shapeType === "gold-divider") {
        const midX = startX + position.width / 2;
        page.drawLine({ start: { x: startX, y: pdfY }, end: { x: midX - 12, y: pdfY }, thickness: lineWidth, color: rgbColor });
        page.drawLine({ start: { x: midX + 12, y: pdfY }, end: { x: endX, y: pdfY }, thickness: lineWidth, color: rgbColor });
        page.drawRectangle({ x: midX - 3, y: pdfY - 3, width: 6, height: 6, color: rgbColor });
      } else {
        page.drawLine({ start: { x: startX, y: pdfY }, end: { x: endX, y: pdfY }, thickness: lineWidth, color: rgbColor });
      }
    } else if (el.type === "shape") {
      const shapeType = el.style?.shapeType || "rectangle";
      const bgColor = el.style?.backgroundColor ? parseColorToRgb(el.style.backgroundColor) : undefined;
      const bColor = el.style?.borderColor ? parseColorToRgb(el.style.borderColor) : undefined;
      const bWidth = el.style?.borderWidth || 1;

      // Canvas rendering
      ctx.save();
      if (el.style?.backgroundColor) {
        ctx.fillStyle = el.style.backgroundColor;
        if (shapeType === "circle") {
          ctx.beginPath();
          ctx.arc(position.x + position.width / 2, position.y + position.height / 2, Math.min(position.width, position.height) / 2, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillRect(position.x, position.y, position.width, position.height);
        }
      }
      if (el.style?.borderColor) {
        ctx.strokeStyle = el.style.borderColor;
        ctx.lineWidth = bWidth;
        if (shapeType === "circle") {
          ctx.beginPath();
          ctx.arc(position.x + position.width / 2, position.y + position.height / 2, Math.min(position.width, position.height) / 2, 0, Math.PI * 2);
          ctx.stroke();
        } else {
          ctx.strokeRect(position.x, position.y, position.width, position.height);
        }
      }
      ctx.restore();

      // PDF rendering
      const pdfY = docHeight - position.y - position.height;
      if (shapeType === "circle") {
        page.drawCircle({
          x: position.x + position.width / 2,
          y: pdfY + position.height / 2,
          size: Math.min(position.width, position.height) / 2,
          color: bgColor,
          borderColor: bColor,
          borderWidth: bColor ? bWidth : 0,
        });
      } else {
        page.drawRectangle({
          x: position.x,
          y: pdfY,
          width: position.width,
          height: position.height,
          color: bgColor,
          borderColor: bColor,
          borderWidth: bColor ? bWidth : 0,
        });
      }
    } else if (el.type === "qr") {
      // Draw QR on Canvas
      try {
        const qrImage = await loadImage(qrBuffer);
        ctx.drawImage(qrImage, position.x, position.y, position.width, position.height);
      } catch (e) {
        console.warn("Failed rendering QR to canvas:", e);
      }

      // Draw QR on PDF
      try {
        const pdfQr = await pdfDoc.embedPng(qrBuffer);
        page.drawImage(pdfQr, {
          x: position.x,
          y: docHeight - position.y - position.height,
          width: position.width,
          height: position.height,
        });
      } catch (e) {
        console.warn("Failed embedding QR to PDF:", e);
      }
    } else if (el.type === "signature" || el.type === "stamp" || el.type === "image") {
      if (el.cloudinaryUrl) {
        try {
          const img = await loadImage(el.cloudinaryUrl);
          ctx.drawImage(img, position.x, position.y, position.width, position.height);

          const imgBytes = await fetch(el.cloudinaryUrl).then((r) => r.arrayBuffer());
          let pdfImg;
          if (el.cloudinaryUrl.endsWith(".png")) {
            pdfImg = await pdfDoc.embedPng(imgBytes);
          } else {
            pdfImg = await pdfDoc.embedJpg(imgBytes);
          }
          page.drawImage(pdfImg, {
            x: position.x,
            y: docHeight - position.y - position.height,
            width: position.width,
            height: position.height,
          });
        } catch (e) {
          console.warn("Failed loading asset element:", e);
        }
      }
    }
  }

  const rawPng = canvas.toBuffer("image/png");
  let pngBuffer = rawPng;
  try {
    pngBuffer = await sharp(rawPng)
      .png({ compressionLevel: 9, palette: true, quality: 90 })
      .toBuffer();
  } catch (err) {
    console.warn("PNG optimization fallback to raw canvas:", err);
    pngBuffer = rawPng;
  }

  const pdfBytes = await pdfDoc.save({ useObjectStreams: true });

  return {
    pdfBuffer: Buffer.from(pdfBytes),
    pngBuffer,
    certificateNumber: options.certificateNumber,
    verificationToken,
    verificationCodeHash,
    verifyUrl,
    layout: {
      elements: elementLayouts,
      hasOverflow,
    },
  };
}
