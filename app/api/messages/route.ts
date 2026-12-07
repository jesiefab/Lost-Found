import type { NextRequest } from "next/server";
import { errorResponse, json, readJson } from "@/lib/http";
import { markAllRead, readInbox, sendMessage } from "@/lib/messages";
import { SESSION_COOKIE, decodeSession } from "@/lib/session";

export const dynamic = "force-dynamic";

/** The signed-in account's conversations, with its unread counts. */
export async function GET(request: NextRequest): Promise<Response> {
  try {
    const user = decodeSession(request.cookies.get(SESSION_COOKIE)?.value);
    if (!user) return json({ threads: [], available: false, note: "sign in to see messages" }, 401);
    return json(await readInbox(user));
  } catch (error) {
    return errorResponse(error);
  }
}

/** Sends one message to the person a post or conversation names. */
export async function POST(request: NextRequest): Promise<Response> {
  try {
    const user = decodeSession(request.cookies.get(SESSION_COOKIE)?.value);
    if (!user) return json({ error: "sign in to send a message" }, 401);
    const body = await readJson(request);
    const message = await sendMessage({
      from: user,
      toName: String(body.to ?? ""),
      body: String(body.body ?? ""),
      item: String(body.item ?? ""),
    });
    return json({ message }, 201);
  } catch (error) {
    return errorResponse(error);
  }
}

/** Marks the whole inbox read (the bell's "mark all read"). */
export async function PATCH(request: NextRequest): Promise<Response> {
  try {
    const user = decodeSession(request.cookies.get(SESSION_COOKIE)?.value);
    if (!user) return json({ error: "sign in first" }, 401);
    await markAllRead(user);
    return json({ ok: true });
  } catch (error) {
    return errorResponse(error);
  }
}
