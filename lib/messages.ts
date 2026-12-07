/**
 * Conversations between accounts.
 *
 * Messages live in their own table (`supabase/add-messages-table.sql`) because
 * they are written by one visitor and read by another, on another device, long
 * after the tab that sent them is gone. A browser-only list could not do that.
 *
 * The board has no user table, so a message is addressed by the name the
 * recipient posts under: `to_key` is that name lowercased, and an inbox is
 * every row whose `to_key` is one of the reader's own names.
 */

import { isConfigured, rest } from "./store/supabase";
import { StoreError } from "./store/types";
import { ownerNames, type SessionUser } from "./session";

export type ThreadMessage = {
  id: number;
  from: "me" | "them";
  text: string;
  /** The post a message is about, if any: "#12 · Blue umbrella". */
  item: string;
  createdAt: string;
};

export type Thread = {
  /** The other person's lowercased name; what a reply is addressed to. */
  key: string;
  name: string;
  item: string;
  unread: number;
  messages: ThreadMessage[];
};

export type InboxRead = {
  threads: Thread[];
  /** False when the board's database has no messages table yet. */
  available: boolean;
  note: string;
};

type Row = {
  id: number;
  from_email: string;
  from_name: string;
  from_key: string;
  to_name: string;
  to_key: string;
  body: string;
  item: string;
  created_at: string;
  read_at: string | null;
};

const TABLE = "messages";
const MAX_BODY = 2000;
const MAX_ITEM = 200;
const ROWS_PER_READ = 500;

export const MESSAGES_SETUP =
  "this board's database has no messages table yet, so messages cannot be delivered. In the Supabase SQL editor run supabase/add-messages-table.sql, then reload this page.";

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

function normalize(row: Row): Row {
  return {
    id: Number(row.id),
    from_email: String(row.from_email ?? ""),
    from_name: String(row.from_name ?? ""),
    from_key: String(row.from_key ?? key(String(row.from_name ?? ""))),
    to_name: String(row.to_name ?? ""),
    to_key: String(row.to_key ?? key(String(row.to_name ?? ""))),
    body: String(row.body ?? ""),
    item: String(row.item ?? ""),
    created_at: String(row.created_at ?? ""),
    read_at: row.read_at ? String(row.read_at) : null,
  };
}

export async function sendMessage(input: {
  from: SessionUser;
  toName: string;
  body: string;
  item?: string;
}): Promise<ThreadMessage> {
  const body = input.body.trim().slice(0, MAX_BODY);
  const toKey = key(input.toName);
  if (!toKey) throw new StoreError("validation", "choose who to message first");
  if (!body) throw new StoreError("validation", "write something before sending");

  const fromName = (input.from.displayName?.trim() || input.from.name).slice(0, 120);
  let rows: Row[] | null;
  try {
    rows = (await rest(TABLE, {
      method: "POST",
      body: JSON.stringify({
        from_email: input.from.email.trim().toLowerCase(),
        from_name: fromName,
        from_key: key(fromName),
        to_name: input.toName.trim().slice(0, 120),
        to_key: toKey,
        body,
        item: (input.item ?? "").trim().slice(0, MAX_ITEM),
      }),
      headers: { Prefer: "return=representation" },
    })) as Row[] | null;
  } catch (error) {
    if (missingTable(error)) throw new StoreError("unavailable", MESSAGES_SETUP);
    throw error;
  }
  if (!rows || rows.length === 0) {
    throw new StoreError("query", "the database accepted the message but returned no row");
  }
  const row = normalize(rows[0]);
  return { id: row.id, from: "me", text: row.body, item: row.item, createdAt: row.created_at };
}

/** Every conversation this account is part of, newest activity last. */
export async function readInbox(user: SessionUser): Promise<InboxRead> {
  const mine = ownerNames(user);
  if (mine.length === 0) return { threads: [], available: true, note: "" };
  if (!isConfigured()) return { threads: [], available: false, note: MESSAGES_SETUP };

  const email = user.email.trim().toLowerCase();
  let incoming: Row[] | null;
  let outgoing: Row[] | null;
  try {
    [incoming, outgoing] = await Promise.all([
      rest(
        `${TABLE}?select=*&to_key=in.${inList(mine)}&order=created_at.asc&limit=${ROWS_PER_READ}`,
      ) as Promise<Row[] | null>,
      rest(
        `${TABLE}?select=*&from_email=eq.${encodeURIComponent(email)}&order=created_at.asc&limit=${ROWS_PER_READ}`,
      ) as Promise<Row[] | null>,
    ]);
  } catch (error) {
    if (missingTable(error)) return { threads: [], available: false, note: MESSAGES_SETUP };
    throw error;
  }

  const seen = new Set<number>();
  const threads = new Map<string, Thread>();
  const add = (row: Row, mineRow: boolean) => {
    const partnerKey = mineRow ? row.to_key : row.from_key;
    if (!partnerKey) return;
    const partnerName = mineRow ? row.to_name : row.from_name;
    let thread = threads.get(partnerKey);
    if (!thread) {
      thread = { key: partnerKey, name: partnerName || partnerKey, item: "", unread: 0, messages: [] };
      threads.set(partnerKey, thread);
    }
    if (!mineRow && !row.read_at) thread.unread += 1;
    if (row.item) thread.item = row.item;
    thread.messages.push({
      id: row.id,
      from: mineRow ? "me" : "them",
      text: row.body,
      item: row.item,
      createdAt: row.created_at,
    });
  };

  for (const row of outgoing ?? []) {
    const clean = normalize(row);
    if (seen.has(clean.id)) continue;
    seen.add(clean.id);
    add(clean, true);
  }
  for (const row of incoming ?? []) {
    const clean = normalize(row);
    if (seen.has(clean.id)) continue;
    seen.add(clean.id);
    add(clean, false);
  }

  const list = Array.from(threads.values()).map((thread) => ({
    ...thread,
    messages: thread.messages.sort((a, b) => a.id - b.id),
  }));
  list.sort((a, b) => {
    const lastA = a.messages[a.messages.length - 1]?.id ?? 0;
    const lastB = b.messages[b.messages.length - 1]?.id ?? 0;
    return lastB - lastA;
  });
  return { threads: list, available: true, note: "" };
}

/** Marks what this account received from one person as read. */
export async function markThreadRead(user: SessionUser, partnerName: string): Promise<void> {
  const mine = ownerNames(user);
  const partner = key(partnerName);
  if (mine.length === 0 || !partner || !isConfigured()) return;
  try {
    await rest(
      `${TABLE}?to_key=in.${inList(mine)}&from_key=eq.${encodeURIComponent(partner)}&read_at=is.null`,
      {
        method: "PATCH",
        body: JSON.stringify({ read_at: new Date().toISOString() }),
        headers: { Prefer: "return=minimal" },
      },
    );
  } catch (error) {
    // A read receipt must never break the conversation it belongs to.
    if (!missingTable(error)) throw error;
  }
}

/** Marks everything this account received as read. */
export async function markAllRead(user: SessionUser): Promise<void> {
  const mine = ownerNames(user);
  if (mine.length === 0 || !isConfigured()) return;
  try {
    await rest(`${TABLE}?to_key=in.${inList(mine)}&read_at=is.null`, {
      method: "PATCH",
      body: JSON.stringify({ read_at: new Date().toISOString() }),
      headers: { Prefer: "return=minimal" },
    });
  } catch (error) {
    if (!missingTable(error)) throw error;
  }
}
