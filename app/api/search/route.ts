import type { NextRequest } from "next/server";
import { SearchEngine, toPayload } from "@/lib/dsa/engine";
import type { Filters } from "@/lib/dsa/types";
import { errorResponse, json } from "@/lib/http";
import { SESSION_COOKIE, decodeSession, ownerNames } from "@/lib/session";
import { readBoard } from "@/lib/store";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest): Promise<Response> {
  try {
    const params = new URL(request.url).searchParams;
    const query = params.get("q") ?? "";
    // "My Finds" / "My Losts": only what the signed-in account posted itself.
    const mine = params.get("mine");
    // A poster's profile lists their own posts by name.
    const reporter = (params.get("reporter") ?? "").trim().toLowerCase();

    const filters: Filters = {
      category: params.get("category") || null,
      status: params.get("status") || null,
      dateFrom: params.get("from") || null,
      dateTo: params.get("to") || null,
    };

    let { items, board } = await readBoard();
    if (mine === "lost" || mine === "found") {
      const user = decodeSession(request.cookies.get(SESSION_COOKIE)?.value);
      // A renamed account's posts may sit under either name.
      const owner = user ? ownerNames(user) : [];
      items = owner.length
        ? items.filter(
            (item) => item.kind === mine && owner.includes(item.reporter.trim().toLowerCase()),
          )
        : [];
    }
    if (reporter) {
      items = items.filter((item) => item.reporter.trim().toLowerCase() === reporter);
    }
    const payload = toPayload(new SearchEngine(items).search(query, filters));
    return json({ ...payload, store: board });
  } catch (error) {
    return errorResponse(error);
  }
}
