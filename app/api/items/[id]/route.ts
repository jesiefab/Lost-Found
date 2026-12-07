import type { NextRequest } from "next/server";
import { toPublic, type Item } from "@/lib/dsa/types";
import { errorResponse, itemId, json, ownerToken, readJson } from "@/lib/http";
import { notifyItemReturned } from "@/lib/notifications-store";
import { SESSION_COOKIE, decodeSession, ownerNames } from "@/lib/session";
import { currentBoard, deleteRow, readBoard, updateRow } from "@/lib/store";
import { showDiagnostics } from "@/lib/flags";

type OwnedCheck = { refusal: Response | null; row: Item | null };

/**
 * Changing a post is the poster's own action, so the browser hides the buttons
 * and this checks the same rule: the session must name the row's reporter.
 * Seed rows have no owner; they belong to the diagnostics build that made them.
 */
async function ownedRow(
  request: NextRequest,
  numericId: number,
  verb: "update" | "delete",
): Promise<OwnedCheck> {
  const user = decodeSession(request.cookies.get(SESSION_COOKIE)?.value);
  if (!user) return { refusal: json({ error: `sign in to ${verb} a post` }, 403), row: null };

  const { items } = await readBoard();
  const row = items.find((item) => item.id === numericId);
  if (!row) return { refusal: json({ error: `item ${numericId} does not exist` }, 404), row: null };
  if (row.isSample) {
    return showDiagnostics
      ? { refusal: null, row }
      : { refusal: json({ error: "sample rows are managed from the diagnostics panel" }, 403), row };
  }
  if (!ownerNames(user).includes(row.reporter.trim().toLowerCase())) {
    return { refusal: json({ error: `you can only ${verb} posts you made` }, 403), row };
  }
  return { refusal: null, row };
}

export const dynamic = "force-dynamic";

type Context = { params: Promise<{ id: string }> };

/** One post, used when a notification is opened to show the post it is about. */
export async function GET(_request: NextRequest, { params }: Context): Promise<Response> {
  try {
    const { id } = await params;
    const numericId = itemId(id);
    const { items } = await readBoard();
    const row = items.find((item) => item.id === numericId);
    if (!row) return json({ error: `item ${numericId} does not exist` }, 404);
    return json({ item: toPublic(row) });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function PATCH(request: NextRequest, { params }: Context): Promise<Response> {
  try {
    const { id } = await params;
    const numericId = itemId(id);
    const body = await readJson(request);
    // A status change (returned / claimed) is the poster's call; the other
    // editable fields keep the owner-token check below.
    let before: Item | null = null;
    if (body && typeof body === "object" && !Array.isArray(body) && "status" in body) {
      const check = await ownedRow(request, numericId, "update");
      if (check.refusal) return check.refusal;
      before = check.row;
    }
    const updated = await updateRow(numericId, body, ownerToken(request));
    // Marking a post returned confirms it to the poster.
    if (body.status === "returned" && before && before.status !== "returned") {
      const user = decodeSession(request.cookies.get(SESSION_COOKIE)?.value);
      if (user) {
        await notifyItemReturned({ user, item: updated }).catch(() => undefined);
      }
    }
    return json({ item: toPublic(updated), store: currentBoard() });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function DELETE(request: NextRequest, { params }: Context): Promise<Response> {
  try {
    const { id } = await params;
    const numericId = itemId(id);
    const check = await ownedRow(request, numericId, "delete");
    if (check.refusal) return check.refusal;
    const removed = await deleteRow(numericId, ownerToken(request));
    return json({ deleted: toPublic(removed), store: currentBoard() });
  } catch (error) {
    return errorResponse(error);
  }
}
