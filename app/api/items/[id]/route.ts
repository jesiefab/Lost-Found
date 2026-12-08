import { auth } from "@/auth";
import { toPublic } from "@/lib/dsa/types";
import { errorResponse, itemId, json, readJson } from "@/lib/http";
import { currentBoard, deleteItemImage, deleteRow, getItem, saveItemImage, updateRow } from "@/lib/store";
import { StoreError } from "@/lib/store/types";
import { parseImage } from "@/lib/validate";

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

export async function PATCH(request: Request, { params }: Context): Promise<Response> {
  try {
    const { id } = await params;
    const targetId = itemId(id);
    const owner = await requireOwner(targetId);
    if (owner instanceof Response) return owner;
    const body = await readJson(request);
    const { image, ...fields } = body;
    const hasImageChange = Object.prototype.hasOwnProperty.call(body, "image");
    const parsed = hasImageChange ? parseImage(image) : null;
    const updated = await updateRow(targetId, fields, owner.userId);
    if (hasImageChange) {
      if (parsed) await saveItemImage(targetId, parsed.mime, parsed.bytes);
      else await deleteItemImage(targetId);
      updated.hasImage = Boolean(parsed);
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
