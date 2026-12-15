import { auth } from "@/auth";
import { toPublic, type Item, type ItemKind, type ItemStatus } from "@/lib/dsa/types";
import { errorResponse, json, readJson } from "@/lib/http";
import { currentBoard, insertRow, saveItemImages } from "@/lib/store";
import { normalizeTags, parseImages } from "@/lib/validate";

export const dynamic = "force-dynamic";

function toItem(body: Record<string, unknown>, owner: string): Item {
  const value = (key: string): string =>
    body[key] === null || body[key] === undefined ? "" : String(body[key]);
  return {
    id: 0,
    kind: value("kind").trim() as ItemKind,
    title: value("title"),
    description: value("description"),
    category: value("category").trim() || "other",
    location: value("location"),
    dateIso: "",
    status: (value("status").trim() || "open") as ItemStatus,
    reporter: value("reporter"),
    tags: normalizeTags(body.tags),
    isSample: false,
    ownerToken: owner,
    tokens: [],
  };
}

export async function POST(request: Request): Promise<Response> {
  try {
    const session = await auth();
    const userId = session?.user?.id;
    const email = session?.user?.email ?? "";
    if (!userId || !email.toLowerCase().endsWith("@g.msuiit.edu.ph")) {
      return json({ error: "sign in with a @g.msuiit.edu.ph Google account to report an item" }, 401);
    }
    const body = await readJson(request);
    // A report that does not exist yet has no stored photos, so only the fresh
    // ones the browser sent can be attached here.
    const photos = parseImages(body.images ?? body.image, 0).flatMap((photo) =>
      photo.kind === "new" ? [{ mime: photo.mime, data: photo.bytes }] : [],
    );
    const item = toItem(body, userId);
    item.dateIso = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Manila" }).format(new Date());
    item.reporter = session.user?.name ?? session.user?.email ?? item.reporter;
    const created = await insertRow(item);
    if (photos.length) {
      await saveItemImages(created.id, photos);
      created.imageCount = photos.length;
      created.hasImage = true;
    }
    return json({ item: toPublic(created), store: currentBoard() }, 201);
  } catch (error) {
    return errorResponse(error);
  }
}
