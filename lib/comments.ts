/**
 * Comments on a post.
 *
 * They live in their own table because a post is written once and commented on
 * many times. The table arrives with `supabase/add-comments-table.sql`; a
 * database that has not run it answers `available: false` and names the
 * migration instead of failing the dialog with a 500.
 */

import { isConfigured, rest } from "./store/supabase";
import { StoreError } from "./store/types";

export type Comment = {
  id: number;
  item_id: number;
  author_name: string;
  author_email: string;
  body: string;
  created_at: string;
};

export type CommentsRead = {
  comments: Comment[];
  /** False when the board's database has no comments table yet. */
  available: boolean;
  note: string;
};

const TABLE = "comments";
const MAX_BODY = 1200;

export const COMMENTS_SETUP =
  "this board's database has no comments table yet. In the Supabase SQL editor run supabase/add-comments-table.sql, then reload this page.";

function missingTable(error: unknown): boolean {
  return error instanceof StoreError && error.code === "not_found";
}

/** PostgREST returns numbers as numbers, but a text-mode proxy may not. */
function normalize(row: Comment): Comment {
  return {
    id: Number(row.id),
    item_id: Number(row.item_id),
    author_name: String(row.author_name ?? ""),
    author_email: String(row.author_email ?? ""),
    body: String(row.body ?? ""),
    created_at: String(row.created_at ?? ""),
  };
}

export async function readComments(itemId: number): Promise<CommentsRead> {
  if (!isConfigured()) return { comments: [], available: false, note: COMMENTS_SETUP };
  try {
    const rows = (await rest(
      `${TABLE}?select=id,item_id,author_name,author_email,body,created_at&item_id=eq.${itemId}&order=created_at.asc&limit=200`,
    )) as Comment[] | null;
    return { comments: (rows ?? []).map(normalize), available: true, note: "" };
  } catch (error) {
    if (missingTable(error)) return { comments: [], available: false, note: COMMENTS_SETUP };
    throw error;
  }
}

export async function insertComment(input: {
  itemId: number;
  authorName: string;
  authorEmail: string;
  body: string;
}): Promise<Comment> {
  const body = input.body.trim().slice(0, MAX_BODY);
  if (!body) throw new StoreError("validation", "write something before posting the comment");

  let rows: Comment[] | null;
  try {
    rows = (await rest(TABLE, {
      method: "POST",
      body: JSON.stringify({
        item_id: input.itemId,
        author_name: input.authorName.trim().slice(0, 120),
        author_email: input.authorEmail.trim().slice(0, 200),
        body,
      }),
      headers: { Prefer: "return=representation" },
    })) as Comment[] | null;
  } catch (error) {
    if (missingTable(error)) throw new StoreError("unavailable", COMMENTS_SETUP);
    throw error;
  }
  if (!rows || rows.length === 0) {
    throw new StoreError("query", "the database accepted the comment but returned no row");
  }
  return normalize(rows[0]);
}
