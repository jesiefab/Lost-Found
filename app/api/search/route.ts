import { SearchEngine, toPayload } from "@/lib/dsa/engine";
import { MIN_QUERY_CHARS } from "@/lib/dsa/tokenize";
import type { Filters } from "@/lib/dsa/types";
import { auth } from "@/auth";
import { errorResponse, json } from "@/lib/http";
import { readBoard } from "@/lib/store";

export const dynamic = "force-dynamic";

export async function GET(request: Request): Promise<Response> {
  try {
    const params = new URL(request.url).searchParams;
    const query = params.get("q") ?? "";
    if (query.trim() && [...query.trim()].length < MIN_QUERY_CHARS) {
      return json({ error: "a query needs at least 2 characters before either path runs" }, 400);
    }

    const sortParam = params.get("sort");
    const filters: Filters = {
      kind: params.get("kind") || null,
      category: params.get("category") || null,
      status: params.get("status") || null,
      dateFrom: params.get("from") || null,
      dateTo: params.get("to") || null,
      sort: sortParam === "oldest" ? "oldest" : sortParam === "newest" ? "newest" : null,
    };

    const { items: boardItems, board } = await readBoard();
    const session = await auth();
    const userId = session?.user?.id ?? "";

    // My Finds / My Losts scope the board to the signed-in user's own reports.
    const mineOnly = params.get("mine") === "1";
    if (mineOnly && !userId) {
      return json(
        { error: "sign in with a @g.msuiit.edu.ph Google account to see your reports" },
        401,
      );
    }
    const items = mineOnly ? boardItems.filter((item) => item.ownerToken === userId) : boardItems;

    const payload = toPayload(new SearchEngine(items).search(query, filters));
    if (userId) {
      const owned = new Set(
        items.filter((item) => item.ownerToken === userId).map((item) => item.id),
      );
      payload.items = payload.items.map((item) => ({ ...item, mine: owned.has(item.id) }));
    }
    return json({ ...payload, store: board });
  } catch (error) {
    return errorResponse(error);
  }
}
