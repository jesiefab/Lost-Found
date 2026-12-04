import { auth } from "@/auth";
import { toPublic } from "@/lib/dsa/types";
import { errorResponse, itemId, json } from "@/lib/http";
import { claimItem, getItem, insertNotification } from "@/lib/store";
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

    const wasClaimed = item.status === "claimed";
    const updated = await claimItem(targetId);

    if (!wasClaimed && item.ownerToken && item.ownerToken !== userId) {
      try {
        await insertNotification({
          recipientToken: item.ownerToken,
          type: "claim",
          itemId: targetId,
          actorToken: userId,
          actorName: session.user?.name ?? session.user?.email ?? userId,
          message: `${session.user?.name ?? session.user?.email ?? "Someone"} thinks item #${targetId} “${item.title}” is theirs`,
        });
      } catch {
        // notification failure must not fail the claim
      }
    }

    return json({ item: toPublic(updated) });
  } catch (error) {
    return errorResponse(error);
  }
}