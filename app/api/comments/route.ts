import type { NextRequest } from "next/server";
import { insertComment, readComments } from "@/lib/comments";
import { errorResponse, itemId, json, readJson } from "@/lib/http";
import { SESSION_COOKIE, decodeSession, displayNameOf } from "@/lib/session";

export const dynamic = "force-dynamic";

/** Every comment on one post, oldest first. */
export async function GET(request: NextRequest): Promise<Response> {
  try {
    const id = itemId(new URL(request.url).searchParams.get("item_id") ?? "");
    return json(await readComments(id));
  } catch (error) {
    return errorResponse(error);
  }
}

/** A signed-in account writes one comment. */
export async function POST(request: NextRequest): Promise<Response> {
  try {
    const user = decodeSession(request.cookies.get(SESSION_COOKIE)?.value);
    if (!user) return json({ error: "sign in to comment on a post" }, 401);

    const body = await readJson(request);
    const id = itemId(String(body.item_id ?? ""));
    const comment = await insertComment({
      itemId: id,
      authorName: displayNameOf(user),
      authorEmail: user.email,
      body: String(body.body ?? ""),
    });
    return json({ comment }, 201);
  } catch (error) {
    return errorResponse(error);
  }
}
