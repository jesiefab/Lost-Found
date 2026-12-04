import { auth } from "@/auth";
import { errorResponse, itemId, json, readJson } from "@/lib/http";
import { getItem, insertComment, insertNotification, listComments } from "@/lib/store";
import { StoreError } from "@/lib/store/types";
import { validateCommentBody } from "@/lib/validate";

export const dynamic = "force-dynamic";

type Context = { params: Promise<{ id: string }> };

export async function GET(_request: Request, { params }: Context): Promise<Response> {
  try {
    const { id } = await params;
    const targetId = itemId(id);
    const item = await getItem(targetId);
    if (!item) throw new StoreError("not_found", `item ${targetId} does not exist`);

    const session = await auth();
    const userId = session?.user?.id;
    const comments = await listComments(targetId);
    const mapped = comments.map((c) => ({
      id: c.id,
      itemId: c.itemId,
      body: c.body,
      author: c.authorName,
      createdAt: c.createdAt,
      mine: Boolean(userId) && userId === c.authorToken,
      canDelete:
        Boolean(userId) &&
        (userId === c.authorToken || userId === item.ownerToken),
    }));
    return json({ comments: mapped });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: Request, { params }: Context): Promise<Response> {
  try {
    const { id } = await params;
    const targetId = itemId(id);
    const item = await getItem(targetId);
    if (!item) throw new StoreError("not_found", `item ${targetId} does not exist`);

    const session = await auth();
    const userId = session?.user?.id;
    const email = session?.user?.email ?? "";
    if (!userId || !email.toLowerCase().endsWith("@g.msuiit.edu.ph")) {
      return json({ error: "sign in with a @g.msuiit.edu.ph Google account to comment" }, 401);
    }

    const body = await readJson(request);
    const text = validateCommentBody(body.body);
    const created = await insertComment(targetId, {
      body: text,
      authorToken: userId,
      authorName: session.user?.name ?? session.user?.email ?? userId,
    });

    if (item.ownerToken && item.ownerToken !== userId) {
      try {
        await insertNotification({
          recipientToken: item.ownerToken,
          type: "comment",
          itemId: targetId,
          actorToken: userId,
          actorName: session.user?.name ?? session.user?.email ?? userId,
          message: `${session.user?.name ?? session.user?.email ?? "Someone"} commented on your report #${targetId} “${item.title}”`,
        });
      } catch {
        // notification failure must not fail the comment
      }
    }

    return json(
      {
        comment: {
          id: created.id,
          itemId: created.itemId,
          body: created.body,
          author: created.authorName,
          createdAt: created.createdAt,
          mine: true,
          canDelete: true,
        },
      },
      201,
    );
  } catch (error) {
    return errorResponse(error);
  }
}
