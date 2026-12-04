import { auth } from "@/auth";
import { errorResponse, json, readJson } from "@/lib/http";
import {
  countUnreadNotifications,
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from "@/lib/store";

export const dynamic = "force-dynamic";

export async function GET(): Promise<Response> {
  try {
    const session = await auth();
    const userId = session?.user?.id;
    const email = session?.user?.email ?? "";
    if (!userId || !email.toLowerCase().endsWith("@g.msuiit.edu.ph")) {
      return json({ error: "sign in with a @g.msuiit.edu.ph Google account" }, 401);
    }
    const notifications = await listNotifications(userId);
    const unread = await countUnreadNotifications(userId);
    return json({
      notifications: notifications.map((n) => ({
        id: n.id,
        type: n.type,
        itemId: n.itemId,
        actorName: n.actorName,
        message: n.message,
        read: n.read,
        createdAt: n.createdAt,
      })),
      unread,
    });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: Request): Promise<Response> {
  try {
    const session = await auth();
    const userId = session?.user?.id;
    const email = session?.user?.email ?? "";
    if (!userId || !email.toLowerCase().endsWith("@g.msuiit.edu.ph")) {
      return json({ error: "sign in with a @g.msuiit.edu.ph Google account" }, 401);
    }

    const body = await readJson(request).catch(() => ({} as Record<string, unknown>));
    if (body.all === true) {
      await markAllNotificationsRead(userId);
      return json({ ok: true });
    }
    const id = Number(body.id);
    if (Number.isFinite(id) && id > 0) {
      await markNotificationRead(id, userId);
      return json({ ok: true });
    }
    return json({ error: "missing id or all" }, 400);
  } catch (error) {
    return errorResponse(error);
  }
}