/**
 * One read path, two backends, and a fallback nobody can mistake for the real
 * thing.
 *
 * Degradation is per response, not sticky: a serverless platform does not
 * guarantee module state between requests, so a sticky flag would be a promise
 * the platform can break silently. The badge describes the answer in front of
 * you instead of the state of a process.
 *
 * Reads degrade; writes do not. Once the fallback is in play a write is refused
 * with `outcome_unknown`, because it may have committed before the connection
 * dropped.
 */

import type { Item } from "../dsa/types";
import {
  clearSamples as supabaseClearSamples,
  deleteItem as supabaseDelete,
  insertItem as supabaseInsert,
  listItems,
  updateItem as supabaseUpdate,
} from "./supabase";
import {
  SNAPSHOT_META,
  memoryClearSamples,
  memoryDelete,
  memoryInsert,
  memoryList,
  memorySize,
  memoryUpdate,
  snapshotItems,
} from "./snapshot";
import { StoreError, type BoardRead, type StoreState } from "./types";

export { StoreError, type StoreState } from "./types";

function snapshotMode(): boolean {
  return (process.env.STORE ?? "").trim().toLowerCase() === "snapshot";
}

function snapshotBoard(): StoreState {
  return {
    source: "snapshot",
    writable: true,
    degraded: false,
    reason: "offline demo",
    rows: memorySize(),
    snapshot: SNAPSHOT_META,
  };
}

export function currentBoard(): StoreState {
  if (snapshotMode()) return snapshotBoard();
  return { source: "supabase", writable: true, degraded: false, reason: "" };
}

export async function readBoard(): Promise<BoardRead> {
  if (snapshotMode()) {
    return { items: memoryList(), board: snapshotBoard() };
  }
  try {
    const items = await listItems();
    return {
      items,
      board: { source: "supabase", writable: true, degraded: false, reason: "", rows: items.length },
    };
  } catch (error) {
    if (!(error instanceof StoreError) || error.code !== "unavailable") throw error;
    const items = snapshotItems();
    return {
      items,
      board: {
        source: "snapshot",
        writable: false,
        degraded: true,
        reason: error.message,
        rows: items.length,
        snapshot: SNAPSHOT_META,
      },
    };
  }
}

export async function probe(): Promise<StoreState> {
  const { board } = await readBoard();
  return board;
}

function refuseWrite(error: unknown): never {
  if (error instanceof StoreError && error.code === "unavailable") {
    throw new StoreError("read_only", error.message, { outcomeUnknown: true });
  }
  throw error;
}

export async function insertRow(item: Item): Promise<Item> {
  if (snapshotMode()) return memoryInsert(item);
  try {
    return await supabaseInsert(item);
  } catch (error) {
    return refuseWrite(error);
  }
}

export async function updateRow(
  itemId: number,
  changes: unknown,
  ownerToken: string,
): Promise<Item> {
  if (snapshotMode()) return memoryUpdate(itemId, changes, ownerToken);
  try {
    return await supabaseUpdate(itemId, changes, ownerToken);
  } catch (error) {
    return refuseWrite(error);
  }
}

export async function deleteRow(itemId: number, ownerToken: string): Promise<Item> {
  if (snapshotMode()) return memoryDelete(itemId, ownerToken);
  try {
    return await supabaseDelete(itemId, ownerToken);
  } catch (error) {
    return refuseWrite(error);
  }
}

export async function clearSampleRows(): Promise<number> {
  if (snapshotMode()) return memoryClearSamples();
  try {
    return await supabaseClearSamples();
  } catch (error) {
    return refuseWrite(error);
  }
}
