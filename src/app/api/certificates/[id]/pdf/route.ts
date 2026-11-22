import { NextResponse } from "next/server";
import { serveDocumentFile } from "@/lib/serve-document";

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    return await serveDocumentFile(req, id, "pdf");
  } catch (err: unknown) {
    console.error("Error serving document PDF:", err);
    return new NextResponse("Internal Server Error", { status: 500 });
  }
}
