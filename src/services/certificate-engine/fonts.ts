import { registerFont } from "canvas";
import fs from "fs";
import path from "path";
import os from "os";
import { PLAYFAIR_BOLD_BASE64, PLAYFAIR_REGULAR_BASE64 } from "./embedded-fonts";

let fontsRegistered = false;

export function registerBundledFonts() {
  if (fontsRegistered) return;
  try {
    const fontDir = path.join(process.cwd(), "public", "fonts");
    const tmpDir = path.join(os.tmpdir(), "cert_fonts");
    if (!fs.existsSync(tmpDir)) {
      try {
        fs.mkdirSync(tmpDir, { recursive: true });
      } catch {
        // ignore
      }
    }

    type FontDef = {
      file: string;
      fallbackFile: string;
      base64?: string;
      family: string;
      weight: string;
      style: string;
    };

    // Tinos is metric-compatible with Times New Roman, so the PNG preview lines up
    // with the PDF (which uses the standard Times-Roman font).
    const serifFamilies = ["Times New Roman", "Times-Roman", "Times", "serif"];
    const serifDefs: FontDef[] = serifFamilies.flatMap((family) => [
      { file: "Tinos-Regular.ttf", fallbackFile: "Times-Regular.ttf", base64: PLAYFAIR_REGULAR_BASE64, family, weight: "normal", style: "normal" },
      { file: "Tinos-Bold.ttf", fallbackFile: "Times-Bold.ttf", base64: PLAYFAIR_BOLD_BASE64, family, weight: "bold", style: "normal" },
      { file: "Tinos-Italic.ttf", fallbackFile: "Tinos-Regular.ttf", family, weight: "normal", style: "italic" },
      { file: "Tinos-Italic.ttf", fallbackFile: "Tinos-Bold.ttf", family, weight: "bold", style: "italic" },
    ]);

    const fontDefs: FontDef[] = [
      ...serifDefs,
      { file: "PlayfairDisplay-Regular.ttf", fallbackFile: "Times-Regular.ttf", base64: PLAYFAIR_REGULAR_BASE64, family: "Playfair Display", weight: "normal", style: "normal" },
      { file: "PlayfairDisplay-Bold.ttf", fallbackFile: "Times-Bold.ttf", base64: PLAYFAIR_BOLD_BASE64, family: "Playfair Display", weight: "bold", style: "normal" },
      { file: "OpenSans-Regular.ttf", fallbackFile: "OpenSans-Regular.ttf", family: "Open Sans", weight: "normal", style: "normal" },
      { file: "OpenSans-Bold.ttf", fallbackFile: "OpenSans-Regular.ttf", family: "Open Sans", weight: "bold", style: "normal" },
      { file: "OpenSans-Italic.ttf", fallbackFile: "OpenSans-Regular.ttf", family: "Open Sans", weight: "normal", style: "italic" },
      { file: "OpenSans-BoldItalic.ttf", fallbackFile: "OpenSans-Bold.ttf", family: "Open Sans", weight: "bold", style: "italic" },
    ];

    for (const f of fontDefs) {
      let resolvedPath = path.join(fontDir, f.file);
      if (!fs.existsSync(resolvedPath)) {
        resolvedPath = path.join(fontDir, f.fallbackFile);
      }
      if (!fs.existsSync(resolvedPath)) {
        const tmpPath = path.join(tmpDir, f.file);
        if (!fs.existsSync(tmpPath) && f.base64) {
          try {
            fs.writeFileSync(tmpPath, Buffer.from(f.base64, "base64"));
          } catch (wErr) {
            console.warn("Could not write font to tmp:", wErr);
          }
        }
        if (fs.existsSync(tmpPath)) {
          resolvedPath = tmpPath;
        }
      }

      if (fs.existsSync(resolvedPath)) {
        try {
          registerFont(resolvedPath, { family: f.family, weight: f.weight, style: f.style });
          // Also register numeric weight
          const numWeight = f.weight === "bold" ? "700" : "400";
          registerFont(resolvedPath, { family: f.family, weight: numWeight, style: f.style });
        } catch {
          // Ignore duplicate registration
        }
      }
    }
    fontsRegistered = true;
  } catch (err) {
    console.warn("Could not register bundled fonts:", err);
  }
}
