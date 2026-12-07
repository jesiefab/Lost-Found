import type { NextRequest } from "next/server";
import { itemId } from "@/lib/http";
import { itemImage } from "@/lib/store/supabase";

export const dynamic = "force-dynamic";

type Context = { params: Promise<{ id: string }> };

/**
 * One post's photo, addressed separately from the list response.
 *
 * Photos are stored as data URLs, and inlining them made every browse/search
 * response ~290 KB. Here they arrive lazily per card and are cached by the
 * browser for a year, so moving between filters costs nothing extra.
 */
export async function GET(_request: NextRequest, { params }: Context): Promise<Response> {
  try {
    const { id } = await params;
    const image = await itemImage(itemId(id));
    if (!image) return new Response("no photo", { status: 404 });
    if (/^https?:\/\//i.test(image)) return Response.redirect(image, 302);

    const match = /^data:([^;,]+);base64,(.*)$/s.exec(image);
    if (!match) return new Response("no photo", { status: 404 });
    const bytes = Buffer.from(match[2], "base64");
    return new Response(bytes, {
      headers: {
        "Content-Type": match[1],
        "Content-Length": String(bytes.length),
        "Cache-Control": "public, max-age=31536000, immutable",
      },
    });
  } catch {
    return new Response("no photo", { status: 404 });
  }
}
