import { errorResponse, json } from "@/lib/http";
import { clearSampleRows, currentBoard } from "@/lib/store";

export const dynamic = "force-dynamic";

export async function DELETE(): Promise<Response> {
  try {
    const removed = await clearSampleRows();
    return json({ removed, store: currentBoard() });
  } catch (error) {
    return errorResponse(error);
  }
}
