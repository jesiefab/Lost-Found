import { auth } from "@/auth";
import { errorResponse, itemId, json } from "@/lib/http";
import { deleteComment, getItem } from "@/lib/store";
import { StoreError } from "@/lib/store/types";

export const dynamic = "force-dynamic";

type Context = { params: Promise<{ id: string; commentId: string }> };

export async function DELETE(_request: Request, { params }: Context): Promise<Response> {
  try {
    const { id, commentId } = await params;
    const targetId = itemId(id);
    const cid = itemId(commentId);
    const item = await getItem(targetId);
    if (!item) throw new StoreError("not_found", `item ${targetId} does not exist`);

    const session = await auth();
    const userId = session?.user?.id;
    const email = session?.user?.email ?? "";
    if (!userId || !email.toLowerCase().endsWith("@g.msuiit.edu.ph")) {
      return json({ error: "sign in with a @g.msuiit.edu.ph Google account" }, 401);
    }

    await deleteComment(targetId, cid, userId);
    return json({ deleted: cid });
  } catch (error) {
    return errorResponse(error);
  }
}
