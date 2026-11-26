import { toPublic } from "@/lib/dsa/types";
import { errorResponse, itemId, json, ownerToken, readJson } from "@/lib/http";
import { currentBoard, deleteRow, updateRow } from "@/lib/store";

export const dynamic = "force-dynamic";

type Context = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, { params }: Context): Promise<Response> {
  try {
    const { id } = await params;
    const body = await readJson(request);
    const updated = await updateRow(itemId(id), body, ownerToken(request));
    return json({ item: toPublic(updated), store: currentBoard() });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function DELETE(request: Request, { params }: Context): Promise<Response> {
  try {
    const { id } = await params;
    const removed = await deleteRow(itemId(id), ownerToken(request));
    return json({ deleted: toPublic(removed), store: currentBoard() });
  } catch (error) {
    return errorResponse(error);
  }
}
