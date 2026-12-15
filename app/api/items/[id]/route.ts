import { auth } from "@/auth";
import { toPublic } from "@/lib/dsa/types";
import { errorResponse, itemId, json, readJson } from "@/lib/http";
import { currentBoard, deleteRow, getItem, getItemImage, saveItemImages, updateRow } from "@/lib/store";
import { StoreError, type PhotoBytes } from "@/lib/store/types";
import { parseImages, type ParsedPhoto } from "@/lib/validate";

export const dynamic = "force-dynamic";

type Context = { params: Promise<{ id: string }> };

export async function GET(request: Request, { params }: Context): Promise<Response> {
  try {
    const { id } = await params;
    const targetId = itemId(id);
    const item = await getItem(targetId);
    if (!item) throw new StoreError("not_found", `item ${targetId} does not exist`);
    const session = await auth();
    const userId = session?.user?.id ?? "";
    return json({ item: { ...toPublic(item), mine: Boolean(userId) && item.ownerToken === userId } });
  } catch (error) {
    return errorResponse(error);
  }
}

async function requireOwner(itemIdValue: number): Promise<{ userId: string } | Response> {
  const session = await auth();
  const userId = session?.user?.id;
  const email = session?.user?.email ?? "";
  if (!userId || !email.toLowerCase().endsWith("@g.msuiit.edu.ph")) {
    return json({ error: "sign in with a @g.msuiit.edu.ph Google account" }, 401);
  }
  return { userId };
}

/**
 * Turn the requested photo list into bytes: fresh ones as they arrived, kept
 * ones read back from this report, so an edit that leaves a photo alone does
 * not re-encode it.
 */
async function resolvePhotos(photos: ParsedPhoto[], targetId: number): Promise<PhotoBytes[]> {
  const resolved: PhotoBytes[] = [];
  for (const photo of photos) {
    if (photo.kind === "new") {
      resolved.push({ mime: photo.mime, data: photo.bytes });
      continue;
    }
    const kept = await getItemImage(targetId, photo.position);
    if (kept) resolved.push(kept);
  }
  return resolved;
}

export async function PATCH(request: Request, { params }: Context): Promise<Response> {
  try {
    const { id } = await params;
    const targetId = itemId(id);
    const owner = await requireOwner(targetId);
    if (owner instanceof Response) return owner;
    const body = await readJson(request);
    const photosSent =
      Object.prototype.hasOwnProperty.call(body, "images") ||
      Object.prototype.hasOwnProperty.call(body, "image");
    const { image, images, ...fields } = body;
    const updated = await updateRow(targetId, fields, owner.userId);
    if (photosSent) {
      const photos = await resolvePhotos(parseImages(images ?? image, targetId), targetId);
      await saveItemImages(targetId, photos);
      updated.imageCount = photos.length;
      updated.hasImage = photos.length > 0;
    }
    return json({ item: toPublic(updated), store: currentBoard() });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function DELETE(request: Request, { params }: Context): Promise<Response> {
  try {
    const { id } = await params;
    const targetId = itemId(id);
    const owner = await requireOwner(targetId);
    if (owner instanceof Response) return owner;
    const removed = await deleteRow(targetId, owner.userId);
    return json({ deleted: toPublic(removed), store: currentBoard() });
  } catch (error) {
    return errorResponse(error);
  }
}
