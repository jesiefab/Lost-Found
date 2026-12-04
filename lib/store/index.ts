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

import type { Comment, Item } from "../dsa/types";
import {
  clearSamples as prismaClearSamples,
  deleteComment as prismaDeleteComment,
  deleteItem as prismaDelete,
  getItem as prismaGetItem,
  insertComment as prismaInsertComment,
  insertItem as prismaInsert,
  listComments as prismaListComments,
  listItems,
  updateItem as prismaUpdate,
} from "./prisma";
import {
  SNAPSHOT_META,
  memoryClearSamples,
  memoryDelete,
  memoryDeleteComment,
  memoryGet,
  memoryInsert,
  memoryInsertComment,
  memoryList,
  memoryListComments,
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
  return { source: "prisma", writable: true, degraded: false, reason: "" };
}

export async function readBoard(): Promise<BoardRead> {
  if (snapshotMode()) {
    return { items: memoryList(), board: snapshotBoard() };
  }
  try {
    const items = await listItems();
    return {
      items,
      board: {     source: "prisma", writable: true, degraded: false, reason: "", rows: items.length },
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
    return await prismaInsert(item);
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
    return await prismaUpdate(itemId, changes, ownerToken);
  } catch (error) {
    return refuseWrite(error);
  }
}

export async function deleteRow(itemId: number, ownerToken: string): Promise<Item> {
  if (snapshotMode()) return memoryDelete(itemId, ownerToken);
  try {
    return await prismaDelete(itemId, ownerToken);
  } catch (error) {
    return refuseWrite(error);
  }
}

export async function getItem(itemId: number): Promise<Item | null> {
  if (snapshotMode()) return memoryGet(itemId) ?? null;
  try {
    return await prismaGetItem(itemId);
  } catch (error) {
    const se = error as StoreError;
    if (se instanceof StoreError && se.code === "unavailable") {
      return memoryGet(itemId) ?? null;
    }
    throw error;
  }
}

export async function listComments(itemId: number): Promise<Comment[]> {
  if (snapshotMode()) return memoryListComments(itemId);
  try {
    return await prismaListComments(itemId);
  } catch (error) {
    const se = error as StoreError;
    if (se instanceof StoreError && se.code === "unavailable") {
      return memoryListComments(itemId);
    }
    throw error;
  }
}

export async function insertComment(
  itemId: number,
  comment: { body: string; authorToken: string; authorName: string },
): Promise<Comment> {
  if (snapshotMode()) return memoryInsertComment(itemId, comment);
  try {
    return await prismaInsertComment(itemId, comment);
  } catch (error) {
    return refuseWrite(error) as never;
  }
}

export async function deleteComment(
  itemId: number,
  commentId: number,
  requesterToken: string,
): Promise<void> {
  if (snapshotMode()) {
    memoryDeleteComment(itemId, commentId, requesterToken);
    return;
  }
  try {
    await prismaDeleteComment(itemId, commentId, requesterToken);
  } catch (error) {
    refuseWrite(error);
  }
}

export async function clearSampleRows(): Promise<number> {
  if (snapshotMode()) return memoryClearSamples();
  try {
    return await prismaClearSamples();
  } catch (error) {
    return refuseWrite(error);
  }
}
