/**
 * Notifications that follow an account.
 *
 * A bell notice is written by one request (a report, a status change) and read
 * by another on another device, so it lives in its own table
 * (`supabase/add-notifications-table.sql`) instead of browser state.
 *
 * Like messages, a notification is addressed by the name the account posts
 * under: `user_key` is that name lowercased, and a reader sees every row whose
 * `user_key` is one of its own names.
 */

import type { Item } from "./dsa/types";
import type { NotificationKind } from "./notifications";
import { displayNameOf, ownerNames, type SessionUser } from "./session";
import { readBoard } from "./store";
import { isConfigured, rest } from "./store/supabase";
import { StoreError } from "./store/types";

export type StoredNotification = {
  id: number;
  kind: NotificationKind;
  title: string;
  body: string;
  item_id: number | null;
  created_at: string;
  read_at: string | null;
};

export type NotesRead = {
  notifications: StoredNotification[];
  /** False when the board's database has no notifications table yet. */
  available: boolean;
  note: string;
};

type Row = Partial<StoredNotification> & { id: number | string };

const TABLE = "notifications";
const ROWS_PER_READ = 100;
const KINDS: NotificationKind[] = ["match", "message", "claim", "returned", "update"];

export const NOTIFICATIONS_SETUP =
  "this board's database has no notifications table yet, so the bell cannot keep them. In the Supabase SQL editor run supabase/add-notifications-table.sql, then reload this page.";

function key(name: string): string {
  return name.trim().toLowerCase().replace(/\s+/g, " ").slice(0, 120);
}

function missingTable(error: unknown): boolean {
  return error instanceof StoreError && error.code === "not_found";
}

/** PostgREST `in.(...)` with names that may contain spaces or commas. */
function inList(names: string[]): string {
  return `(${names.map((name) => `"${name.replace(/"/g, '\\"')}"`).join(",")})`;
}

function normalize(row: Row): StoredNotification {
  const kind = String(row.kind ?? "update") as NotificationKind;
  return {
    id: Number(row.id),
    kind: KINDS.includes(kind) ? kind : "update",
    title: String(row.title ?? ""),
    body: String(row.body ?? ""),
    item_id: row.item_id === null || row.item_id === undefined ? null : Number(row.item_id),
    created_at: String(row.created_at ?? ""),
    read_at: row.read_at ? String(row.read_at) : null,
  };
}

/**
 * Writes one notification. A failing table must never break the action that
 * caused the notice (posting, returning), so this reports instead of throwing.
 */
export async function pushNotification(input: {
  toName: string;
  kind: NotificationKind;
  title: string;
  body: string;
  itemId?: number | null;
}): Promise<void> {
  const toKey = key(input.toName);
  if (!toKey || !isConfigured()) return;
  try {
    await rest(TABLE, {
      method: "POST",
      body: JSON.stringify({
        user_key: toKey,
        user_name: input.toName.trim().slice(0, 120),
        kind: input.kind,
        title: input.title.slice(0, 160),
        body: input.body.slice(0, 300),
        item_id: input.itemId ?? null,
      }),
      headers: { Prefer: "return=minimal" },
    });
  } catch (error) {
    if (!missingTable(error)) console.error("notification not stored:", error);
  }
}

/** This account's newest notifications, newest first. */
export async function readNotifications(user: SessionUser): Promise<NotesRead> {
  const mine = ownerNames(user);
  if (mine.length === 0) return { notifications: [], available: true, note: "" };
  if (!isConfigured())
    return { notifications: [], available: false, note: NOTIFICATIONS_SETUP };
  try {
    const rows = (await rest(
      `${TABLE}?select=*&user_key=in.${inList(mine)}&order=created_at.desc&limit=${ROWS_PER_READ}`,
    )) as Row[] | null;
    return {
      notifications: (rows ?? []).map(normalize).filter((note) => note.id > 0),
      available: true,
      note: "",
    };
  } catch (error) {
    if (missingTable(error)) return { notifications: [], available: false, note: NOTIFICATIONS_SETUP };
    throw error;
  }
}

/** Marks every notification (or just `ids`) of this account as read. */
export async function markNotificationsRead(user: SessionUser, ids?: number[]): Promise<void> {
  const mine = ownerNames(user);
  if (mine.length === 0 || !isConfigured()) return;
  const only =
    ids && ids.length > 0 ? `&id=in.(${ids.filter((id) => Number.isInteger(id) && id > 0).join(",")})` : "";
  try {
    await rest(`${TABLE}?user_key=in.${inList(mine)}&read_at=is.null${only}`, {
      method: "PATCH",
      body: JSON.stringify({ read_at: new Date().toISOString() }),
      headers: { Prefer: "return=minimal" },
    });
  } catch (error) {
    if (!missingTable(error)) throw error;
  }
}

// -- events ----------------------------------------------------------------

/** Words that carry no match signal: they appear in almost every post. */
const STOP = new Set([
  "the", "and", "for", "with", "from", "this", "that", "these", "those", "was", "were",
  "lost", "found", "item", "items", "report", "reported", "my", "mine", "your", "you",
  "our", "their", "his", "her", "its", "a", "an", "of", "in", "on", "at", "to", "is",
  "it", "i", "me", "near", "around", "about", "please", "help", "someone", "anyone",
  "student", "msu", "iit", "campus", "may", "kani", "ako", "ang", "ng", "sa", "ko",
]);

function stem(word: string): string {
  if (word.length > 4 && word.endsWith("s") && !word.endsWith("ss")) return word.slice(0, -1);
  return word;
}

function keywords(item: Item): Set<string> {
  const text = [item.title, item.description, item.category, item.tags.join(" ")].join(" ");
  const words = text
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .map(stem)
    .filter((word) => word.length >= 3 && !STOP.has(word));
  return new Set(words.slice(0, 60));
}

function shared(a: Set<string>, b: Set<string>): string[] {
  return Array.from(a).filter((word) => b.has(word));
}

/**
 * Called after a report is stored: confirms the report to its poster and tells
 * everyone whose lost post shares keywords with it that a possible match is up.
 */
export async function notifyPublished(input: {
  user: SessionUser | null;
  item: Item;
}): Promise<void> {
  const { user, item } = input;
  if (item.isSample) return;

  if (user) {
    await pushNotification({
      toName: item.reporter || displayNameOf(user),
      kind: "update",
      title: "Post Approved!",
      body: `Your report “${item.title}” has been approved and is now posted on the board.`,
      itemId: item.id,
    });
  }

  let items: Item[] = [];
  try {
    ({ items } = await readBoard());
  } catch {
    return;
  }

  const wanted = keywords(item);
  if (wanted.size === 0) return;
  const posterKeys = new Set(
    [user ? displayNameOf(user) : "", user?.name ?? "", item.reporter]
      .map((name) => key(name ?? ""))
      .filter(Boolean),
  );

  const candidates = items
    .filter(
      (row) =>
        row.id !== item.id &&
        row.kind === "lost" &&
        row.status === "open" &&
        !row.isSample &&
        row.reporter.trim() &&
        !posterKeys.has(key(row.reporter)),
    )
    .map((row) => ({ row, overlap: shared(wanted, keywords(row)) }))
    .filter(({ row, overlap }) => {
      if (overlap.length >= 2) return true;
      return overlap.length === 1 && row.category === item.category && item.category !== "other";
    })
    .sort((a, b) => b.overlap.length - a.overlap.length)
    .slice(0, 5);

  for (const { row } of candidates) {
    await pushNotification({
      toName: row.reporter,
      kind: "match",
      title: "Possible Match Found!",
      body: `A ${item.kind} item “${item.title}” matches your lost item report “${row.title}”.`,
      itemId: item.id,
    });
  }
}

/** Called when a poster marks their own post returned, confirming it to them. */
export async function notifyItemReturned(input: {
  user: SessionUser;
  item: Item;
}): Promise<void> {
  const { user, item } = input;
  await pushNotification({
    toName: item.reporter || displayNameOf(user),
    kind: "returned",
    title: "Item Successfully Returned",
    body: "Your reported item has been marked as returned.",
    itemId: item.id,
  });
}
