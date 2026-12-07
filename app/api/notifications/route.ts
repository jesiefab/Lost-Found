import type { NextRequest } from "next/server";
import { errorResponse, json, readJson } from "@/lib/http";
import { markNotificationsRead, readNotifications } from "@/lib/notifications-store";
import { SESSION_COOKIE, decodeSession } from "@/lib/session";

export const dynamic = "force-dynamic";

/** The signed-in account's notifications, newest first. */
export async function GET(request: NextRequest): Promise<Response> {
  try {
    const user = decodeSession(request.cookies.get(SESSION_COOKIE)?.value);
    if (!user)
      return json({ notifications: [], available: false, note: "sign in to see notifications" }, 401);
    return json(await readNotifications(user));
  } catch (error) {
    return errorResponse(error);
  }
}

/** Marks the bell read: everything, or only the `ids` the caller opened. */
export async function PATCH(request: NextRequest): Promise<Response> {
  try {
    const user = decodeSession(request.cookies.get(SESSION_COOKIE)?.value);
    if (!user) return json({ error: "sign in first" }, 401);
    const body = await readJson(request);
    const ids = Array.isArray(body.ids)
      ? body.ids.map((id) => Number(id)).filter((id) => Number.isInteger(id) && id > 0)
      : undefined;
    await markNotificationsRead(user, ids);
    return json({ ok: true });
  } catch (error) {
    return errorResponse(error);
  }
}
