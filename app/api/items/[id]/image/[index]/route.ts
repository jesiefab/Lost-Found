import { errorResponse, itemId as parseItemId } from "@/lib/http";
import { getItemImage } from "@/lib/store";

export const dynamic = "force-dynamic";

/** One attached photo by position: 0 is the first photo the reporter chose. */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string; index: string }> },
): Promise<Response> {
  try {
    const { id, index } = await params;
    const targetId = parseItemId(id);
    const position = Number(index);
    if (!Number.isInteger(position) || position < 0) {
      return new Response("no photo at that position", { status: 404 });
    }
    const image = await getItemImage(targetId, position);
    if (!image) return new Response("no photo at that position", { status: 404 });

    const bytes = new Uint8Array(image.data);
    return new Response(bytes, {
      headers: {
        "Content-Type": image.mime,
        "Content-Length": String(bytes.byteLength),
        "Cache-Control": "no-cache",
      },
    });
  } catch (error) {
    return errorResponse(error);
  }
}
