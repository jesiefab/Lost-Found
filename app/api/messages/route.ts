import { toConversations } from "@/lib/dsa/types";
import { errorResponse, json, readJson } from "@/lib/http";
import { aboutItems } from "@/lib/messageAbout";
import { sessionUser } from "@/lib/session";
import {
  countUnreadMessages,
  getComment,
  getItem,
  insertMessage,
  insertNotification,
  listUserMessages,
} from "@/lib/store";
import { StoreError } from "@/lib/store/types";
import { validateMessageBody } from "@/lib/validate";

export const dynamic = "force-dynamic";

export async function GET(): Promise<Response> {
  try {
    const user = await sessionUser();
    if (user instanceof Response) return user;
    const messages = await listUserMessages(user.userId);
    const unread = await countUnreadMessages(user.userId);
    const conversations = toConversations(messages, user.userId);
    // Name the reports these conversations are about, so a row can say which
    // post the other person privately commented from.
    const items = await aboutItems(conversations.map((conversation) => conversation.aboutItemId));
    return json({ conversations, unread, items });
  } catch (error) {
    return errorResponse(error);
  }
}

/**
 * Start or continue a conversation. Either name the recipient directly
 * (`toToken`) or point at a report (`itemId`); the server resolves the report's
 * owner so the browser never needs an owner token.
 */
export async function POST(request: Request): Promise<Response> {
  try {
    const user = await sessionUser();
    if (user instanceof Response) return user;

    const body = await readJson(request);
    const text = validateMessageBody(body.body);

    // The report a private message was started from travels with the message,
    // so the inbox and the thread can name the post instead of guessing.
    let about: { id: number; title: string; reporter: string; ownerToken: string } | null = null;
    if (body.itemId !== undefined) {
      const targetId = Number(body.itemId);
      if (!Number.isInteger(targetId) || targetId <= 0) {
        throw new StoreError("validation", "itemId must be a positive integer");
      }
      const item = await getItem(targetId);
      if (!item) throw new StoreError("not_found", `item ${targetId} does not exist`);
      about = {
        id: item.id,
        title: item.title,
        reporter: item.reporter,
        ownerToken: item.ownerToken,
      };
    }

    let toToken = typeof body.toToken === "string" ? body.toToken.trim() : "";
    let toName = typeof body.toName === "string" ? body.toName.trim() : "";

    if (!toToken && body.commentId !== undefined) {
      const commentIdValue = Number(body.commentId);
      if (!Number.isInteger(commentIdValue) || commentIdValue <= 0) {
        throw new StoreError("validation", "commentId must be a positive integer");
      }
      const comment = await getComment(commentIdValue);
      if (!comment) throw new StoreError("not_found", `comment ${commentIdValue} does not exist`);
      toToken = comment.authorToken;
      toName = comment.authorName || "the commenter";
    }

    if (!toToken && about) {
      if (!about.ownerToken) {
        throw new StoreError("validation", "that report has no owner to message");
      }
      toToken = about.ownerToken;
      toName = about.reporter || "the reporter";
    }

    if (!toToken) return json({ error: "missing recipient" }, 400);
    if (toToken === user.userId) {
      return json({ error: "you cannot message yourself about your own report" }, 400);
    }

    const message = await insertMessage({
      fromToken: user.userId,
      fromName: user.name,
      toToken,
      toName,
      body: text,
      itemId: about ? about.id : null,
    });

    try {
      await insertNotification({
        recipientToken: toToken,
        type: "message",
        itemId: about ? about.id : null,
        actorToken: user.userId,
        actorName: user.name,
        message: about
          ? `${user.name} sent you a private message about #${about.id} “${about.title}”`
          : `${user.name} sent you a private message`,
      });
    } catch {
      // a missing bell entry must not fail the message itself
    }

    return json({ message }, 201);
  } catch (error) {
    return errorResponse(error);
  }
}
