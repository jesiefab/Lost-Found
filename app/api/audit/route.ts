import { SearchEngine } from "@/lib/dsa/engine";
import { errorResponse, json } from "@/lib/http";
import { readBoard } from "@/lib/store";

export const dynamic = "force-dynamic";

export async function GET(): Promise<Response> {
  try {
    const { items, board } = await readBoard();
    const payload = new SearchEngine(items).audit();
    return json({ ...payload, store: board });
  } catch (error) {
    return errorResponse(error);
  }
}
