import { toPublic, type Item, type ItemKind, type ItemStatus } from "@/lib/dsa/types";
import { errorResponse, json, ownerToken, readJson } from "@/lib/http";
import { currentBoard, insertRow } from "@/lib/store";
import { normalizeTags } from "@/lib/validate";

export const dynamic = "force-dynamic";

function toItem(body: Record<string, unknown>, token: string): Item {
  const value = (key: string): string =>
    body[key] === null || body[key] === undefined ? "" : String(body[key]);
  return {
    id: 0,
    kind: value("kind").trim() as ItemKind,
    title: value("title"),
    description: value("description"),
    category: value("category").trim() || "other",
    location: value("location"),
    dateIso: value("date_iso"),
    status: (value("status").trim() || "open") as ItemStatus,
    reporter: value("reporter"),
    tags: normalizeTags(body.tags),
    isSample: false,
    ownerToken: token,
    tokens: [],
  };
}

export async function POST(request: Request): Promise<Response> {
  try {
    const body = await readJson(request);
    const created = await insertRow(toItem(body, ownerToken(request)));
    return json({ item: toPublic(created), store: currentBoard() }, 201);
  } catch (error) {
    return errorResponse(error);
  }
}
