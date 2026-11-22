import { NextResponse } from "next/server";
import { Asset } from "@/models";
import { deleteFromCloudinary, uploadToCloudinary } from "@/services/storage";
import { ApiError, apiError, isValidObjectId, requireSession } from "@/lib/tenant";

type AssetType = "logo" | "signature" | "stamp" | "seal" | "watermark" | "other";
const ALLOWED_TYPES: AssetType[] = ["logo", "signature", "stamp", "seal", "watermark", "other"];
const ALLOWED_MIME = /^image\/(png|jpe?g|webp|svg\+xml)$/;
const MAX_BYTES = 8 * 1024 * 1024;
const ROLES = { roles: ["super_admin", "admin", "staff"] as ("super_admin" | "admin" | "staff")[] };

export async function POST(req: Request) {
  try {
    const session = await requireSession(req, ROLES);

    const formData = await req.formData();
    const file = formData.get("file");
    if (!(file instanceof File)) throw new ApiError(400, "No file provided");
    if (!ALLOWED_MIME.test(file.type)) throw new ApiError(415, "Upload a PNG, JPG, WEBP or SVG image.");
    if (file.size > MAX_BYTES) throw new ApiError(413, "Image is larger than 8 MB.");

    const name = String(formData.get("name") || file.name || "Asset").slice(0, 120);
    const rawType = String(formData.get("type") || "logo");
    const type: AssetType = ALLOWED_TYPES.includes(rawType as AssetType) ? (rawType as AssetType) : "logo";

    const buffer = Buffer.from(await file.arrayBuffer());
    const uploadResult = await uploadToCloudinary(buffer, {
      folder: `institutions/${session.institutionId}/assets`,
      resourceType: "image",
    });

    const asset = await Asset.create({
      institutionId: session.institutionId,
      name,
      type,
      cloudinaryPublicId: uploadResult.storageKey,
      url: uploadResult.url,
      mimeType: file.type,
      bytes: uploadResult.bytes,
      width: uploadResult.width,
      height: uploadResult.height,
      createdBy: session.userId,
    });

    return NextResponse.json({ success: true, asset });
  } catch (err: unknown) {
    return apiError(err, "Asset upload error");
  }
}

export async function GET(req: Request) {
  try {
    const session = await requireSession(req, ROLES);
    const assets = await Asset.find({ institutionId: session.institutionId }).sort({ createdAt: -1 });
    return NextResponse.json({ success: true, assets });
  } catch (err: unknown) {
    return apiError(err, "Fetch assets error");
  }
}

/** Delete an asset from the library (templates already using its URL keep their copy). */
export async function DELETE(req: Request) {
  try {
    const session = await requireSession(req, { roles: ["super_admin", "admin"] });
    const id = new URL(req.url).searchParams.get("id");
    if (!isValidObjectId(id)) throw new ApiError(400, "Asset id required");

    const asset = await Asset.findOneAndDelete({ _id: id, institutionId: session.institutionId });
    if (!asset) throw new ApiError(404, "Asset not found");

    if (asset.cloudinaryPublicId && !String(asset.url || "").startsWith("data:")) {
      await deleteFromCloudinary(asset.cloudinaryPublicId, "image").catch(() => false);
    }
    return NextResponse.json({ success: true });
  } catch (err: unknown) {
    return apiError(err, "Delete asset error");
  }
}
