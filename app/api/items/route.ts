import type { NextRequest } from "next/server";
import { toPublic, type Item, type ItemKind, type ItemStatus } from "@/lib/dsa/types";
import { errorResponse, json, ownerToken, readJson } from "@/lib/http";
import { notifyPublished } from "@/lib/notifications-store";
import { SESSION_COOKIE, decodeSession, displayNameOf } from "@/lib/session";
import { currentBoard, insertRow } from "@/lib/store";
import { normalizeTags } from "@/lib/validate";

export const dynamic = "force-dynamic";

function toItem(body: Record<string, unknown>, token: string): Item {
  const value = (key: string): string =>
    body[key] === null || body[key] === undefined ? "" : String(body[key]);
  return {
    id: 0,
    kind: value("kind").trim() as ItemKind,
    title: value("title"),
    description: value("description"),
    category: value("category").trim() || "other",
    location: value("location"),
    dateIso: value("date_iso"),
    status: (value("status").trim() || "open") as ItemStatus,
    reporter: value("reporter"),
    tags: normalizeTags(body.tags),
    image: value("image"),
    isSample: false,
    ownerToken: token,
    tokens: [],
  };
}

export async function POST(request: NextRequest): Promise<Response> {
  try {
    const body = await readJson(request);
    const item = toItem(body, ownerToken(request));
    // A signed-in post belongs to the account: "My Finds" / "My Losts" look for
    // exactly this name, so the session's name is stamped in.
    const user = decodeSession(request.cookies.get(SESSION_COOKIE)?.value);
    if (user) item.reporter = displayNameOf(user);
    const created = await insertRow(item);
    // The bell notice and possible-match checks are best-effort: a missing
    // notifications table must not turn a saved report into an error.
    await notifyPublished({ user, item: created }).catch(() => undefined);
    return json({ item: toPublic(created), store: currentBoard() }, 201);
  } catch (error) {
    return errorResponse(error);
  }
}
