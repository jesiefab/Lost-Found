import { errorResponse, json } from "@/lib/http";
import { aboutItems } from "@/lib/messageAbout";
import { sessionUser } from "@/lib/session";
import { listThread, markThreadRead } from "@/lib/store";

export const dynamic = "force-dynamic";

type Context = { params: Promise<{ token: string }> };

/** One thread. The store scopes the query to the signed-in user. */
export async function GET(_request: Request, { params }: Context): Promise<Response> {
  try {
    const user = await sessionUser();
    if (user instanceof Response) return user;
    const { token } = await params;
    const peerToken = decodeURIComponent(token ?? "").trim();
    if (!peerToken) return json({ error: "missing conversation" }, 400);

    await markThreadRead(user.userId, peerToken);
    const messages = await listThread(user.userId, peerToken);

    // The newest message names the other side, whether it went out or came in.
    const last = messages[messages.length - 1];
    const peerName = last
      ? last.fromToken === user.userId
        ? last.toName
        : last.fromName
      : "";

    // Titles of the reports these lines were sent from, so each private comment
    // can show the post it is about.
    const items = await aboutItems(messages.map((message) => message.itemId));

    return json({
      messages,
      peer: { token: peerToken, name: peerName || "Unknown user" },
      items,
    });
  } catch (error) {
    return errorResponse(error);
  }
}
