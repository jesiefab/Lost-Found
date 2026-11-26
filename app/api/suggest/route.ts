import { SearchEngine } from "@/lib/dsa/engine";
import { errorResponse, json } from "@/lib/http";
import { readBoard } from "@/lib/store";

export const dynamic = "force-dynamic";

export async function GET(request: Request): Promise<Response> {
  try {
    const params = new URL(request.url).searchParams;
    const prefix = (params.get("prefix") ?? "").trim().toLowerCase();
    let limit = Number.parseInt(params.get("limit") ?? "8", 10);
    if (!Number.isFinite(limit)) limit = 8;
    limit = Math.min(Math.max(limit, 1), 20);

    const { items } = await readBoard();
    return json({ prefix, suggestions: new SearchEngine(items).suggestions(prefix, limit) });
  } catch (error) {
    return errorResponse(error);
  }
}
