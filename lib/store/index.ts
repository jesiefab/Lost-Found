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

import type { Comment, Item, Message, Notification, NotificationType } from "../dsa/types";
import {
  hasClaimNotice as prismaHasClaimNotice,
  clearSamples as prismaClearSamples,
  countUnreadMessages as prismaCountUnreadMessages,
  countUnreadNotifications as prismaCountUnreadNotifications,
  deleteComment as prismaDeleteComment,
  deleteItem as prismaDelete,
  deleteItemImages as prismaDeleteItemImages,
  deleteNotificationsForItem as prismaDeleteNotificationsForItem,
  getComment as prismaGetComment,
  getItem as prismaGetItem,
  insertComment as prismaInsertComment,
  insertMessage as prismaInsertMessage,
  insertItem as prismaInsert,
  insertNotification as prismaInsertNotification,
  getItemImage as prismaGetItemImage,
  saveItemImages as prismaSaveItemImages,
  listComments as prismaListComments,
  listItems,
  listNotifications as prismaListNotifications,
  listThread as prismaListThread,
  listUserMessages as prismaListUserMessages,
  markThreadRead as prismaMarkThreadRead,
  markAllNotificationsRead as prismaMarkAllNotificationsRead,
  markNotificationRead as prismaMarkNotificationRead,
  updateItem as prismaUpdate,
} from "./prisma";
import {
  SNAPSHOT_META,
  memoryHasClaimNotice,
  memoryClearSamples,
  memoryCountUnreadNotifications,
  memoryDelete,
  memoryDeleteComment,
  memoryDeleteImages,
  memoryDeleteNotificationsForItem,
  memoryInsertNotification,
  memoryListNotifications,
  memoryMarkAllNotificationsRead,
  memoryMarkNotificationRead,
  memoryGetImage,
  memorySaveImages,
  memoryGet,
  memoryGetComment,
  memoryInsert,
  memoryInsertComment,
  memoryInsertMessage,
  memoryList,
  memoryCountUnreadMessages,
  memoryListThread,
  memoryListUserMessages,
  memoryMarkThreadRead,
  memoryListComments,
  memorySize,
  memoryUpdate,
  snapshotItems,
} from "./snapshot";
import { StoreError, type BoardRead, type PhotoBytes, type StoreState } from "./types";

export { StoreError, type PhotoBytes, type StoreState } from "./types";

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
  if (snapshotMode()) {
    const item = memoryDelete(itemId, ownerToken);
    memoryDeleteNotificationsForItem(itemId);
    return item;
  }
  try {
    const item = await prismaDelete(itemId, ownerToken);
    await prismaDeleteNotificationsForItem(itemId).catch(() => undefined);
    return item;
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

/** Replace a report's whole photo list, in the order given. */
export async function saveItemImages(itemId: number, photos: PhotoBytes[]): Promise<void> {
  if (snapshotMode()) {
    memorySaveImages(itemId, photos);
    return;
  }
  try {
    await prismaSaveItemImages(itemId, photos);
  } catch (error) {
    refuseWrite(error);
  }
}

export async function deleteItemImages(itemId: number): Promise<void> {
  if (snapshotMode()) {
    memoryDeleteImages(itemId);
    return;
  }
  try {
    await prismaDeleteItemImages(itemId);
  } catch (error) {
    refuseWrite(error);
  }
}

export async function getItemImage(
  itemId: number,
  position = 0,
): Promise<PhotoBytes | null> {
  if (snapshotMode()) return memoryGetImage(itemId, position);
  try {
    return await prismaGetItemImage(itemId, position);
  } catch (error) {
    if (error instanceof StoreError && error.code === "unavailable") {
      return memoryGetImage(itemId, position);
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

export async function getComment(commentId: number): Promise<Comment | null> {
  if (snapshotMode()) return memoryGetComment(commentId);
  return prismaGetComment(commentId);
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

export async function hasClaimNotice(
  itemId: number,
  actorToken: string,
  recipientToken: string,
): Promise<boolean> {
  if (snapshotMode()) return memoryHasClaimNotice(itemId, actorToken, recipientToken);
  try {
    return await prismaHasClaimNotice(itemId, actorToken, recipientToken);
  } catch (error) {
    const se = error as StoreError;
    if (se instanceof StoreError && se.code === "unavailable") {
      return memoryHasClaimNotice(itemId, actorToken, recipientToken);
    }
    throw error;
  }
}

export async function listNotifications(recipientToken: string): Promise<Notification[]> {
  if (snapshotMode()) return memoryListNotifications(recipientToken);
  try {
    return await prismaListNotifications(recipientToken);
  } catch (error) {
    const se = error as StoreError;
    if (se instanceof StoreError && se.code === "unavailable") {
      return memoryListNotifications(recipientToken);
    }
    throw error;
  }
}

export async function countUnreadNotifications(recipientToken: string): Promise<number> {
  if (snapshotMode()) return memoryCountUnreadNotifications(recipientToken);
  try {
    return await prismaCountUnreadNotifications(recipientToken);
  } catch (error) {
    const se = error as StoreError;
    if (se instanceof StoreError && se.code === "unavailable") {
      return memoryCountUnreadNotifications(recipientToken);
    }
    throw error;
  }
}

export async function insertNotification(input: {
  recipientToken: string;
  type: NotificationType;
  itemId: number | null;
  actorToken: string;
  actorName: string;
  message: string;
}): Promise<Notification> {
  if (snapshotMode()) return memoryInsertNotification(input);
  try {
    return await prismaInsertNotification(input);
  } catch (error) {
    return refuseWrite(error) as never;
  }
}

export async function markNotificationRead(id: number, recipientToken: string): Promise<void> {
  if (snapshotMode()) {
    memoryMarkNotificationRead(id, recipientToken);
    return;
  }
  try {
    await prismaMarkNotificationRead(id, recipientToken);
  } catch (error) {
    refuseWrite(error);
  }
}

export async function markAllNotificationsRead(recipientToken: string): Promise<void> {
  if (snapshotMode()) {
    memoryMarkAllNotificationsRead(recipientToken);
    return;
  }
  try {
    await prismaMarkAllNotificationsRead(recipientToken);
  } catch (error) {
    refuseWrite(error);
  }
}

export async function deleteNotificationsForItem(itemId: number): Promise<void> {
  if (snapshotMode()) {
    memoryDeleteNotificationsForItem(itemId);
    return;
  }
  try {
    await prismaDeleteNotificationsForItem(itemId);
  } catch (error) {
    const se = error as StoreError;
    if (se instanceof StoreError && se.code === "unavailable") {
      memoryDeleteNotificationsForItem(itemId);
      return;
    }
    throw error;
  }
}

// -- private messages --------------------------------------------------------

export async function insertMessage(input: {
  fromToken: string;
  fromName: string;
  toToken: string;
  toName: string;
  body: string;
  itemId?: number | null;
}): Promise<Message> {
  if (snapshotMode()) return memoryInsertMessage(input);
  try {
    return await prismaInsertMessage(input);
  } catch (error) {
    return refuseWrite(error) as never;
  }
}

export async function listUserMessages(userToken: string): Promise<Message[]> {
  if (snapshotMode()) return memoryListUserMessages(userToken);
  try {
    return await prismaListUserMessages(userToken);
  } catch (error) {
    const se = error as StoreError;
    if (se instanceof StoreError && se.code === "unavailable") {
      return memoryListUserMessages(userToken);
    }
    throw error;
  }
}

export async function listThread(userToken: string, peerToken: string): Promise<Message[]> {
  if (snapshotMode()) return memoryListThread(userToken, peerToken);
  try {
    return await prismaListThread(userToken, peerToken);
  } catch (error) {
    const se = error as StoreError;
    if (se instanceof StoreError && se.code === "unavailable") {
      return memoryListThread(userToken, peerToken);
    }
    throw error;
  }
}

export async function markThreadRead(userToken: string, peerToken: string): Promise<void> {
  if (snapshotMode()) {
    memoryMarkThreadRead(userToken, peerToken);
    return;
  }
  try {
    await prismaMarkThreadRead(userToken, peerToken);
  } catch (error) {
    refuseWrite(error);
  }
}

export async function countUnreadMessages(userToken: string): Promise<number> {
  if (snapshotMode()) return memoryCountUnreadMessages(userToken);
  try {
    return await prismaCountUnreadMessages(userToken);
  } catch (error) {
    const se = error as StoreError;
    if (se instanceof StoreError && se.code === "unavailable") {
      return memoryCountUnreadMessages(userToken);
    }
    throw error;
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
