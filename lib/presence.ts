/**
 * Who is on the board right now.
 *
 * A heartbeat every 30 s refreshes the account's entry; anything older than
 * PRESENCE_TTL_MS is offline. On a platform that runs several serverless
 * instances, a per-process map is not enough — a read can land on an instance
 * that never saw the heartbeat — so the entry is kept in Supabase when it is
 * configured, with the in-memory map as the fallback for local/snapshot runs.
 */

import { isConfigured, rest } from "./store/supabase";
import { StoreError } from "./store/types";

/** A heartbeat every ~30 s keeps the entry fresh for one minute. */
export const PRESENCE_TTL_MS = 60 * 1000;

const TABLE = "presence";

type Entry = { names: string[]; lastSeen: number };

const STORE_KEY = "__lf_presence_registry__";

function registry(): Map<string, Entry> {
  const holder = globalThis as unknown as Record<string, Map<string, Entry> | undefined>;
  if (!holder[STORE_KEY]) holder[STORE_KEY] = new Map<string, Entry>();
  return holder[STORE_KEY] as Map<string, Entry>;
}

function normalize(value: string): string {
  return value.trim().toLowerCase();
}

function missingTable(error: unknown): boolean {
  return error instanceof StoreError && error.code === "not_found";
}

function memoryTouch(email: string, names: string[]): void {
  const map = registry();
  const now = Date.now();
  map.set(email, { names, lastSeen: now });
  for (const [other, entry] of map) {
    if (now - entry.lastSeen > PRESENCE_TTL_MS) map.delete(other);
  }
}

function memoryActive(): string[] {
  const cutoff = Date.now() - PRESENCE_TTL_MS;
  const names = new Set<string>();
  for (const entry of registry().values()) {
    if (entry.lastSeen < cutoff) continue;
    for (const name of entry.names) names.add(name);
  }
  return Array.from(names);
}

/** Records that this account was just seen, under every name it shows as. */
export async function touchPresence(email: string, names: string[]): Promise<void> {
  const key = normalize(email);
  if (!key) return;
  const list = Array.from(new Set(names.map(normalize).filter(Boolean)));
  memoryTouch(key, list);
  if (!isConfigured()) return;
  try {
    await rest(TABLE, {
      method: "POST",
      body: JSON.stringify({ email: key, names: list, last_seen: new Date().toISOString() }),
      // One row per account: the heartbeat updates it instead of piling up.
      headers: { Prefer: "resolution=merge-duplicates,return=minimal" },
    });
  } catch (error) {
    if (!missingTable(error)) console.error("presence not stored:", error);
  }
}

/** The names (display name and Google name) of accounts seen recently. */
export async function activeNames(): Promise<string[]> {
  if (isConfigured()) {
    try {
      const cutoff = new Date(Date.now() - PRESENCE_TTL_MS).toISOString();
      const rows = (await rest(
        `${TABLE}?select=names&last_seen=gt.${encodeURIComponent(cutoff)}`,
      )) as { names?: string[] }[] | null;
      const names = new Set<string>();
      for (const row of rows ?? []) {
        for (const name of row.names ?? []) {
          const clean = normalize(String(name));
          if (clean) names.add(clean);
        }
      }
      return Array.from(names);
    } catch (error) {
      if (!missingTable(error)) console.error("presence read failed:", error);
    }
  }
  return memoryActive();
}

/** Drops this account immediately (tab closed / signed out). */
export async function clearPresence(email: string): Promise<void> {
  const key = normalize(email);
  if (!key) return;
  registry().delete(key);
  if (!isConfigured()) return;
  try {
    await rest(`${TABLE}?email=eq.${encodeURIComponent(key)}`, { method: "DELETE" });
  } catch (error) {
    if (!missingTable(error)) console.error("presence not cleared:", error);
  }
}
