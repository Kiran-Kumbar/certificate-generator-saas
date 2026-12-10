import { NextResponse } from "next/server";
import { dbConnect } from "@/lib/mongodb";
import { Certificate } from "@/models";
import { ApiError, isValidObjectId, requireSession } from "@/lib/tenant";

/**
 * Stream a document's PDF or PNG. Allowed for signed-in members of the owning
 * workspace, or for anyone holding the document's verification token (`?t=`),
 * which is what the public QR verification page uses.
 */
export async function serveDocumentFile(req: Request, id: string, kind: "pdf" | "png") {
  await dbConnect();
  if (!isValidObjectId(id)) return new NextResponse("Not found", { status: 404 });

  const params = new URL(req.url).searchParams;
  const token = params.get("t");
  let filter: Record<string, unknown>;
  if (token) {
    filter = { _id: id, verificationToken: token };
  } else {
    try {
      const session = await requireSession(req);
      filter = { _id: id, institutionId: session.institutionId };
    } catch (err) {
      const status = err instanceof ApiError ? err.status : 401;
      return new NextResponse("Sign in to view this document", { status });
    }
  }

  const cert = await Certificate.findOne(filter).select("pdfUrl pngUrl certificateNumber");
  const url = kind === "pdf" ? cert?.pdfUrl : cert?.pngUrl;
  if (!cert || !url) return new NextResponse("Document not found", { status: 404 });

  let buffer: Buffer | null = null;
  if (url.startsWith("data:")) {
    buffer = Buffer.from(url.split(",")[1] || "", "base64");
  } else {
    const res = await fetch(url, { cache: "no-store" });
    if (res.ok) buffer = Buffer.from(await res.arrayBuffer());
  }
  if (!buffer) return new NextResponse("Unable to load document", { status: 502 });

  const filename = `${(cert.certificateNumber || "document").replace(/[^A-Za-z0-9._-]/g, "_")}.${kind}`;
  return new NextResponse(new Uint8Array(buffer), {
    status: 200,
    headers: {
      "Content-Type": kind === "pdf" ? "application/pdf" : "image/png",
      "Content-Disposition": `${params.get("download") ? "attachment" : "inline"}; filename="${filename}"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
