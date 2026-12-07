/**
 * Supabase over the REST data API, called with plain `fetch`.
 *
 * Two things this module refuses to do:
 *
 * * Let a hung connection hold the demo hostage. Every request is bounded at
 *   5 s; when it expires the call raises and `readBoard` answers from the
 *   snapshot.
 * * Let an infrastructure failure escape as a generic 500. Everything is
 *   mapped onto `StoreError` ("unavailable" for "the database is gone",
 *   "validation" for constraint violations, "query" for our own query bugs,
 *   which must not be masked as an outage).
 */

import { fromRow, type Item, type ItemRow } from "../dsa/types";
import { fieldsOf, validateNew, validatePatch } from "../validate";
import { StoreError } from "./types";

const TIMEOUT_MS = 5000;
const TABLE = "items";
const IMAGE_COLUMN_SQL = "alter table items add column if not exists image text not null default '';";

export function credentials(): { url: string; key: string } {
  const url = (process.env.SUPABASE_URL ?? "").trim();
  const key = (
    process.env.SUPABASE_SECRET_KEY ??
    process.env.SUPABASE_SERVICE_ROLE_KEY ??
    ""
  ).trim();
  return { url, key };
}

export function isConfigured(): boolean {
  const { url, key } = credentials();
  return Boolean(url && key);
}

function describe(error: unknown): string {
  if (error instanceof Error) return error.message || error.name;
  return String(error);
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

type PostgrestError = { code?: unknown; message?: unknown; hint?: unknown };

function classify(status: number, body: unknown): StoreError {
  const record = (body && typeof body === "object" ? body : {}) as PostgrestError;
  const code = typeof record.code === "string" ? record.code : "";
  const message = String(record.message ?? record.hint ?? `HTTP ${status}`).trim();
  const detail = code || String(status);

  if (status === 401 || status === 403 || code === "PGRST301" || code === "PGRST302" || code === "42501") {
    return new StoreError("unavailable", `database refused the request (${detail}): ${message}`.slice(0, 240));
  }
  if (status >= 500) {
    return new StoreError("unavailable", `database error ${detail}: ${message}`.slice(0, 240));
  }
  if (status === 404) return new StoreError("not_found", message.slice(0, 240));
  if (status === 400 || status === 409 || status === 422 || /^2[23]/.test(code)) {
    return new StoreError("validation", `${message || "rejected by the database"} (${detail})`.slice(0, 240));
  }
  if (code.startsWith("PGRST1")) {
    return new StoreError("query", `query error ${code}: ${message}`.slice(0, 240));
  }
  return new StoreError("unavailable", `database error ${detail}: ${message}`.slice(0, 240));
}

export async function rest(path: string, init: RequestInit = {}): Promise<unknown> {
  const { url, key } = credentials();
  if (!url || !key) {
    throw new StoreError(
      "unavailable",
      "Supabase is not configured: set SUPABASE_URL and SUPABASE_SECRET_KEY (or the older SUPABASE_SERVICE_ROLE_KEY)",
    );
  }

  let response: Response;
  try {
    response = await fetch(`${url}/rest/v1/${path}`, {
      ...init,
      headers: {
        apikey: key,
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json",
        Accept: "application/json",
        ...(init.headers as Record<string, string> | undefined),
      },
      signal: AbortSignal.timeout(TIMEOUT_MS),
      cache: "no-store",
    });
  } catch (error) {
    throw new StoreError("unavailable", `database unreachable: ${describe(error)}`.slice(0, 240));
  }

  const text = await response.text();
  const body = text ? parseJson(text) : null;
  if (!response.ok) throw classify(response.status, body);
  return body;
}

/**
 * PostgREST answers a write that names a column the table does not have with
 * PGRST204 (“Could not find the 'image' column … in the schema cache”). That
 * message is unreadable to whoever is trying to report an item, so it is
 * replaced with the migration that fixes it.
 */
function explainImageColumn(error: unknown): unknown {
  if (error instanceof StoreError && /image/i.test(error.message)) {
    if (/PGRST204/.test(error.message) || /column .*image/i.test(error.message)) {
      return new StoreError(
        "validation",
        `this board's items table has no image column, so the photo cannot be saved. In the Supabase SQL editor run: ${IMAGE_COLUMN_SQL} then reload this page`,
      );
    }
  }
  return error;
}

async function fetchRow(itemId: number): Promise<ItemRow> {
  const rows = (await rest(`${TABLE}?select=*&id=eq.${itemId}&limit=1`)) as ItemRow[] | null;
  if (!rows || rows.length === 0) {
    throw new StoreError("not_found", `item ${itemId} does not exist`);
  }
  return rows[0];
}

// -- reads ----------------------------------------------------------------
export async function listItems(): Promise<Item[]> {
  const rows = (await rest(`${TABLE}?select=*&order=id.asc`)) as ItemRow[] | null;
  return (rows ?? []).map((row) => fromRow(row));
}

/** One row's photo, for the cached `/api/items/<id>/photo` route. */
export async function itemImage(itemId: number): Promise<string> {
  const rows = (await rest(`${TABLE}?select=image&id=eq.${itemId}&limit=1`)) as
    | { image?: string }[]
    | null;
  if (!rows || rows.length === 0) {
    throw new StoreError("not_found", `item ${itemId} does not exist`);
  }
  return String(rows[0].image ?? "");
}

export async function getItem(itemId: number): Promise<Item | null> {
  const rows = (await rest(`${TABLE}?select=*&id=eq.${itemId}&limit=1`)) as ItemRow[] | null;
  return rows && rows.length ? fromRow(rows[0]) : null;
}

// -- writes ---------------------------------------------------------------
export async function insertItem(item: Item): Promise<Item> {
  if (!item.ownerToken) throw new StoreError("validation", "owner_token is required");
  const clean = validateNew(fieldsOf(item));
  const payload: Record<string, unknown> = {
    kind: clean.kind,
    title: clean.title,
    description: clean.description,
    category: clean.category,
    location: clean.location,
    date_iso: clean.date_iso,
    status: clean.status,
    reporter: clean.reporter,
    tags: clean.tags ?? [],
    owner_token: item.ownerToken,
    is_sample: item.isSample,
  };
  // The image column arrived after the first release; sending it only when a
  // photo was attached keeps a database that has not run the ALTER working.
  if (clean.image) payload.image = clean.image;

  let rows: ItemRow[] | null;
  try {
    rows = (await rest(TABLE, {
      method: "POST",
      body: JSON.stringify(payload),
      headers: { Prefer: "return=representation" },
    })) as ItemRow[] | null;
  } catch (error) {
    throw explainImageColumn(error);
  }
  if (!rows || rows.length === 0) {
    throw new StoreError("query", "Supabase accepted the insert but returned no row");
  }
  return fromRow(rows[0]);
}

export async function updateItem(
  itemId: number,
  changes: unknown,
  ownerToken: string,
): Promise<Item> {
  const clean = validatePatch(changes);
  const row = await fetchRow(itemId);
  if (!ownerToken || ownerToken !== (row.owner_token ?? "")) {
    throw new StoreError("not_owner", "owner token does not match this item");
  }
  if (Object.keys(clean).length === 0) return fromRow(row);

  let rows: ItemRow[] | null;
  try {
    rows = (await rest(
      `${TABLE}?id=eq.${itemId}&owner_token=eq.${encodeURIComponent(ownerToken)}`,
      {
        method: "PATCH",
        body: JSON.stringify(clean),
        headers: { Prefer: "return=representation" },
      },
    )) as ItemRow[] | null;
  } catch (error) {
    throw explainImageColumn(error);
  }
  if (!rows || rows.length === 0) {
    throw new StoreError("query", "the update matched no row; the item changed mid-edit");
  }
  return fromRow(rows[0]);
}

export async function deleteItem(itemId: number, ownerToken: string): Promise<Item> {
  const row = await fetchRow(itemId);
  if (!ownerToken || ownerToken !== (row.owner_token ?? "")) {
    throw new StoreError("not_owner", "owner token does not match this item");
  }
  await rest(`${TABLE}?id=eq.${itemId}&owner_token=eq.${encodeURIComponent(ownerToken)}`, {
    method: "DELETE",
  });
  return fromRow(row);
}

export async function clearSamples(): Promise<number> {
  const rows = (await rest(`${TABLE}?select=id&is_sample=eq.true`)) as { id: number }[] | null;
  if (!rows || rows.length === 0) return 0;
  await rest(`${TABLE}?is_sample=eq.true`, { method: "DELETE" });
  return rows.length;
}
