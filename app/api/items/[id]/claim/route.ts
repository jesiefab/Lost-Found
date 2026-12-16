import { auth } from "@/auth";
import { errorResponse, itemId, json } from "@/lib/http";
import { getItem, hasClaimNotice, insertNotification } from "@/lib/store";
import { StoreError } from "@/lib/store/types";

export const dynamic = "force-dynamic";

type Context = { params: Promise<{ id: string }> };

export async function POST(_request: Request, { params }: Context): Promise<Response> {
  try {
    const { id } = await params;
    const targetId = itemId(id);

    const session = await auth();
    const userId = session?.user?.id;
    const email = session?.user?.email ?? "";
    if (!userId || !email.toLowerCase().endsWith("@g.msuiit.edu.ph")) {
      return json({ error: "sign in with a @g.msuiit.edu.ph Google account" }, 401);
    }

    const item = await getItem(targetId);
    if (!item) throw new StoreError("not_found", `item ${targetId} does not exist`);
    if (item.kind === "lost") {
      return json({ error: "lost reports cannot be claimed" }, 400);
    }
    if (item.status === "returned") {
      return json({ error: "this report is already marked returned" }, 400);
    }
    if (!item.ownerToken) {
      return json({ error: "this report has no reporter to notify" }, 400);
    }
    if (item.ownerToken === userId) {
      return json({ error: "you cannot claim your own report" }, 400);
    }

    const alreadyNotified = await hasClaimNotice(targetId, userId, item.ownerToken);
    if (alreadyNotified) {
      return json({ ok: true, alreadyNotified: true });
    }

    await insertNotification({
      recipientToken: item.ownerToken,
      type: "claim",
      itemId: targetId,
      actorToken: userId,
      actorName: session.user?.name ?? session.user?.email ?? userId,
      message: `${session.user?.name ?? session.user?.email ?? "Someone"} thinks item #${targetId} “${item.title}” is theirs`,
    });

    return json({ ok: true, alreadyNotified: false });
  } catch (error) {
    return errorResponse(error);
  }
}
