import type { NextRequest } from "next/server";
import { errorResponse, json, readJson } from "@/lib/http";
import { markThreadRead } from "@/lib/messages";
import { SESSION_COOKIE, decodeSession } from "@/lib/session";

export const dynamic = "force-dynamic";

/** Marks one conversation read: `{ name: "Faye Wong" }`. */
export async function POST(request: NextRequest): Promise<Response> {
  try {
    const user = decodeSession(request.cookies.get(SESSION_COOKIE)?.value);
    if (!user) return json({ error: "sign in first" }, 401);
    const body = await readJson(request);
    await markThreadRead(user, String(body.name ?? ""));
    return json({ ok: true });
  } catch (error) {
    return errorResponse(error);
  }
}
