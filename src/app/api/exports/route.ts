import { NextResponse } from "next/server";
import { dbConnect } from "@/lib/mongodb";
import { Certificate, User } from "@/models";
import { verifyAuthToken } from "@/lib/auth";
import { PDFDocument } from "pdf-lib";
import * as archiver from "archiver";
import { Readable } from "stream";
import { buildExportPaths, ExportGroupBy } from "@/lib/export-naming";

async function getPdfBuffer(url?: string): Promise<Buffer | null> {
  if (!url) return null;
  try {
    if (url.startsWith("data:")) {
      const b64 = url.split(",")[1];
      return Buffer.from(b64, "base64");
    }
    const res = await fetch(url);
    if (!res.ok) return null;
    return Buffer.from(await res.arrayBuffer());
  } catch (e) {
    console.warn("Failed fetching PDF buffer from url:", e);
    return null;
  }
}

export async function POST(req: Request) {
  try {
    await dbConnect();
    const auth = verifyAuthToken(req);

    let user = auth ? await User.findById(auth.userId) : null;
    if (!user && auth?.email) {
      user = await User.findOne({ email: auth.email });
    }
    if (!user) {
      user = await User.findOne();
    }

    const { certificateIds, mode, groupBy } = await req.json(); // mode: "zip" | "combined_pdf"

    if (!certificateIds || !Array.isArray(certificateIds) || certificateIds.length === 0) {
      return NextResponse.json({ error: "No certificates selected" }, { status: 400 });
    }

    const query: Record<string, unknown> = { _id: { $in: certificateIds } };
    if (user?.institutionId) {
      query.institutionId = user.institutionId;
    }

    const found = await Certificate.find(query).populate("batchId", "name");
    // Keep the order the user sees/selected in the library
    const byId = new Map(found.map((c) => [String(c._id), c]));
    const certificates = certificateIds.map((id: string) => byId.get(String(id))).filter(Boolean) as typeof found;

    if (certificates.length === 0) {
      return NextResponse.json({ error: "No matching certificates found" }, { status: 404 });
    }

    if (mode === "combined_pdf") {
      const mergedPdf = await PDFDocument.create();
      let pageCount = 0;

      for (const cert of certificates) {
        try {
          const pdfBuffer = await getPdfBuffer(cert.pdfUrl);
          if (!pdfBuffer) continue;
          const pdfDoc = await PDFDocument.load(pdfBuffer);
          const copiedPages = await mergedPdf.copyPages(pdfDoc, pdfDoc.getPageIndices());
          copiedPages.forEach((page) => {
            mergedPdf.addPage(page);
            pageCount++;
          });
        } catch (e) {
          console.warn(`Failed merging PDF for certificate ${cert.certificateNumber}:`, e);
        }
      }

      if (pageCount === 0) {
        return NextResponse.json({ error: "Could not load any valid certificate PDFs to merge" }, { status: 400 });
      }

      const mergedPdfBytes = await mergedPdf.save();
      return new NextResponse(Buffer.from(mergedPdfBytes), {
        headers: {
          "Content-Type": "application/pdf",
          "Content-Disposition": `attachment; filename="Combined_Certificates_${Date.now()}.pdf"`,
        },
      });
    }

    if (mode === "zip") {
      const archive = (archiver as unknown as (format: string, options: Record<string, unknown>) => archiver.Archiver)(
        "zip",
        { zlib: { level: 9 } }
      );
      const stream = new Readable({ read() {} });

      archive.on("data", (chunk: Buffer) => stream.push(chunk));
      archive.on("end", () => stream.push(null));
      archive.on("error", (err: Error) => {
        console.error("Archive stream error:", err);
        stream.destroy(err);
      });

      const validGroups: ExportGroupBy[] = ["none", "batch", "college", "date"];
      const paths = buildExportPaths(
        certificates.map((c) => ({
          _id: String(c._id),
          certificateNumber: c.certificateNumber,
          studentName: c.studentName,
          issuedAt: c.issuedAt,
          recipientData: c.recipientData as Record<string, unknown>,
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          batchName: (c.batchId as any)?.name,
        })),
        validGroups.includes(groupBy) ? groupBy : "none"
      );

      (async () => {
        for (const [index, cert] of certificates.entries()) {
          try {
            const pdfBuffer = await getPdfBuffer(cert.pdfUrl);
            if (!pdfBuffer) continue;
            archive.append(pdfBuffer, { name: paths[index] });
          } catch (e) {
            console.warn(`Failed zipping certificate ${cert.certificateNumber}:`, e);
          }
        }
        await archive.finalize();
      })();

      return new NextResponse(stream as unknown as ReadableStream, {
        headers: {
          "Content-Type": "application/zip",
          "Content-Disposition": `attachment; filename="Certificates_Bundle_${Date.now()}.zip"`,
        },
      });
    }

    return NextResponse.json({ error: "Invalid mode. Use 'zip' or 'combined_pdf'" }, { status: 400 });
  } catch (err: unknown) {
    const errorMsg = err instanceof Error ? err.message : "Export error";
    return NextResponse.json({ error: errorMsg }, { status: 500 });
  }
}
