import { errorResponse, itemId as parseItemId } from "@/lib/http";
import { getItemImage } from "@/lib/store";

export const dynamic = "force-dynamic";

/** The first photo for one report. Cards point at this URL, so the board's
 * JSON payload stays small no matter how many photos are attached. */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<Response> {
  try {
    const id = parseItemId((await params).id);
    const image = await getItemImage(id, 0);
    if (!image) return new Response("no photo for that report", { status: 404 });

    const bytes = new Uint8Array(image.data);
    return new Response(bytes, {
      headers: {
        "Content-Type": image.mime,
        "Content-Length": String(bytes.byteLength),
        // A report's photos can be replaced under the same URL, so the browser
        // must revalidate rather than keep the first copy forever.
        "Cache-Control": "no-cache",
      },
    });
  } catch (error) {
    return errorResponse(error);
  }
}
