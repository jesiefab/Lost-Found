/**
 * The committed 500 rows, shipped inside the function.
 *
 * Two uses, one module: `STORE=snapshot` is the deliberate offline demo
 * (writes live in memory and die with the process, which the badge says out
 * loud), and read-only is the degraded mode `readBoard` falls back to when the
 * database is unreachable — there, a write is refused rather than invented,
 * because the real database may already hold it.
 */

import { readFileSync } from "node:fs";
import { join } from "node:path";
import rawSnapshot from "../../data/snapshot.json";
import { fromRow, type Comment, type Item, type ItemRow, type Message, type Notification, type NotificationType } from "../dsa/types";
import { applyCleanFields, fieldsOf, validateCommentBody, validateMessageBody, validateNew, validatePatch } from "../validate";
import { StoreError, type PhotoBytes } from "./types";

type SnapshotPayload = {
  seed_version: string;
  seed?: number;
  count: number;
  sha256: string;
  rows: ItemRow[];
};

const payload = rawSnapshot as unknown as SnapshotPayload;

if (payload.count !== payload.rows.length) {
  throw new Error("snapshot count does not match its rows");
}

export const SNAPSHOT_META = {
  seed_version: payload.seed_version,
  count: payload.count,
  sha256: payload.sha256,
};

export function snapshotRows(): ItemRow[] {
  return payload.rows;
}

export function snapshotItems(): Item[] {
  return payload.rows.map((row) => fromRow(row));
}

// -- the offline demo's writable copy --------------------------------------
let memory: Map<number, Item> | null = null;
let nextId = 1;

function ensureMemory(): Map<number, Item> {
  if (memory) return memory;
  const map = new Map<number, Item>();
  for (const item of snapshotItems()) map.set(item.id, item);
  memory = map;
  nextId = (map.size ? Math.max(...map.keys()) : 0) + 1;
  return map;
}

export function memoryList(): Item[] {
  return [...ensureMemory().values()].sort((left, right) => left.id - right.id);
}

export function memoryGet(itemId: number): Item | undefined {
  return ensureMemory().get(itemId);
}

export function memorySize(): number {
  return ensureMemory().size;
}

export function memoryInsert(item: Item): Item {
  if (!item.ownerToken) throw new StoreError("validation", "owner_token is required");
  const clean = validateNew(fieldsOf(item));
  const map = ensureMemory();
  const itemId = nextId;
  nextId += 1;
  const created = applyCleanFields({ ...item, id: itemId, tokens: [], isSample: false }, clean);
  map.set(itemId, created);
  return created;
}

export function memoryUpdate(itemId: number, changes: unknown, ownerToken: string): Item {
  const map = ensureMemory();
  const item = map.get(itemId);
  if (!item) throw new StoreError("not_found", `item ${itemId} does not exist`);
  if (!ownerToken || ownerToken !== item.ownerToken) {
    throw new StoreError("not_owner", "owner token does not match this item");
  }
  const clean = validatePatch(changes);
  // The reporter is set when the report is made and never edited afterwards.
  delete clean.reporter;
  if (Object.keys(clean).length === 0) return item;
  const updated = applyCleanFields(item, clean);
  map.set(itemId, updated);
  return updated;
}

export function memoryDelete(itemId: number, ownerToken: string): Item {
  const map = ensureMemory();
  const item = map.get(itemId);
  if (!item) throw new StoreError("not_found", `item ${itemId} does not exist`);
  if (!ownerToken || ownerToken !== item.ownerToken) {
    throw new StoreError("not_owner", "owner token does not match this item");
  }
  map.delete(itemId);
  memoryDeleteNotificationsForItem(itemId);
  return item;
}

// -- attached photos (offline demo only; the database keeps the real ones) --
const imageMemory = new Map<number, PhotoBytes[]>();
let imagesLoaded = false;

function ensureImages(): void {
  if (imagesLoaded) return;
  imagesLoaded = true;
  for (const row of payload.rows) {
    try {
      const data = readFileSync(join(process.cwd(), "data", "sample-images", `${row.id}.svg`));
      imageMemory.set(row.id, [{ mime: "image/svg+xml", data: new Uint8Array(data) }]);
    } catch {
      // no sample image for this row
    }
  }
}

/** Replace a report's whole photo list, in the order given. */
export function memorySaveImages(itemId: number, photos: PhotoBytes[]): void {
  const kept = photos.slice(0, 5).map((photo) => ({
    mime: photo.mime,
    data: new Uint8Array(photo.data),
  }));
  if (kept.length) imageMemory.set(itemId, kept);
  else imageMemory.delete(itemId);
  const item = ensureMemory().get(itemId);
  if (item) {
    ensureMemory().set(itemId, {
      ...item,
      hasImage: kept.length > 0,
      imageCount: kept.length,
    });
  }
}

export function memoryGetImage(itemId: number, position = 0): PhotoBytes | null {
  ensureImages();
  return imageMemory.get(itemId)?.[position] ?? null;
}

export function memoryDeleteImages(itemId: number): void {
  memorySaveImages(itemId, []);
}

export function memoryHasClaimNotice(itemId: number, actorToken: string, recipientToken: string): boolean {
  return notificationMemory.some(
    (n) =>
      n.type === "claim" &&
      n.itemId === itemId &&
      n.actorToken === actorToken &&
      n.recipientToken === recipientToken,
  );
}

// -- notifications (in-memory, for the offline demo / degraded reads) ------
let notificationMemory: Notification[] = [];
let nextNotificationId = 1;

export function memoryListNotifications(recipientToken: string): Notification[] {
  return notificationMemory
    .filter((n) => n.recipientToken === recipientToken)
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
    .slice(0, 50);
}

export function memoryCountUnreadNotifications(recipientToken: string): number {
  return notificationMemory.filter((n) => n.recipientToken === recipientToken && !n.read).length;
}

export function memoryInsertNotification(input: {
  recipientToken: string;
  type: NotificationType;
  itemId: number | null;
  actorToken: string;
  actorName: string;
  message: string;
}): Notification {
  const created: Notification = {
    id: nextNotificationId++,
    recipientToken: input.recipientToken,
    type: input.type,
    itemId: input.itemId,
    actorToken: input.actorToken,
    actorName: input.actorName,
    message: input.message,
    read: false,
    createdAt: new Date().toISOString(),
  };
  notificationMemory = [created, ...notificationMemory];
  return created;
}

export function memoryMarkNotificationRead(id: number, recipientToken: string): void {
  notificationMemory = notificationMemory.map((n) =>
    n.id === id && n.recipientToken === recipientToken ? { ...n, read: true } : n,
  );
}

export function memoryMarkAllNotificationsRead(recipientToken: string): void {
  notificationMemory = notificationMemory.map((n) =>
    n.recipientToken === recipientToken ? { ...n, read: true } : n,
  );
}

export function memoryDeleteNotificationsForItem(itemId: number): void {
  notificationMemory = notificationMemory.filter((n) => n.itemId !== itemId);
}

export function memoryClearSamples(): number {
  const map = ensureMemory();
  const doomed = [...map.values()].filter((item) => item.isSample).map((item) => item.id);
  for (const itemId of doomed) map.delete(itemId);
  return doomed.length;
}

// -- private messages (in-memory, for the offline demo / degraded reads) ----
let messageMemory: Message[] = [];
let nextMessageId = 1;

export function memoryInsertMessage(input: {
  fromToken: string;
  fromName: string;
  toToken: string;
  toName: string;
  body: string;
  itemId?: number | null;
}): Message {
  const body = validateMessageBody(input.body);
  if (!input.fromToken || !input.toToken) {
    throw new StoreError("validation", "both sender and recipient are required");
  }
  const created: Message = {
    id: nextMessageId++,
    fromToken: input.fromToken,
    fromName: input.fromName || input.fromToken,
    toToken: input.toToken,
    toName: input.toName || input.toToken,
    body,
    itemId: input.itemId ?? null,
    read: false,
    createdAt: new Date().toISOString(),
  };
  messageMemory = [...messageMemory, created];
  return created;
}

export function memoryListUserMessages(userToken: string): Message[] {
  return messageMemory
    .filter((m) => m.fromToken === userToken || m.toToken === userToken)
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime() || b.id - a.id)
    .slice(0, 500);
}

export function memoryListThread(userToken: string, peerToken: string): Message[] {
  return messageMemory
    .filter(
      (m) =>
        (m.fromToken === userToken && m.toToken === peerToken) ||
        (m.fromToken === peerToken && m.toToken === userToken),
    )
    .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime() || a.id - b.id)
    .slice(-300);
}

export function memoryMarkThreadRead(userToken: string, peerToken: string): void {
  messageMemory = messageMemory.map((m) =>
    m.toToken === userToken && m.fromToken === peerToken && !m.read ? { ...m, read: true } : m,
  );
}

export function memoryCountUnreadMessages(userToken: string): number {
  return messageMemory.filter((m) => m.toToken === userToken && !m.read).length;
}

// -- comments (in-memory, for the offline demo / degraded reads) -------------
let commentMemory: Map<number, Comment[]> | null = null;
let nextCommentId = 1;

function ensureCommentMemory(): Map<number, Comment[]> {
  if (commentMemory) return commentMemory;
  commentMemory = new Map<number, Comment[]>();
  return commentMemory;
}

export function memoryListComments(itemId: number): Comment[] {
  const map = ensureCommentMemory();
  return [...(map.get(itemId) ?? [])].sort(
    (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime(),
  );
}

export function memoryGetComment(commentId: number): Comment | null {
  if (!commentMemory) return null;
  for (const list of commentMemory.values()) {
    const found = list.find((comment) => comment.id === commentId);
    if (found) return found;
  }
  return null;
}

export function memoryInsertComment(
  itemId: number,
  comment: { body: string; authorToken: string; authorName: string },
): Comment {
  const body = validateCommentBody(comment.body);
  if (!comment.authorToken) throw new StoreError("validation", "author_token is required");
  const map = ensureCommentMemory();
  const created: Comment = {
    id: nextCommentId++,
    itemId,
    body,
    authorToken: comment.authorToken,
    authorName: comment.authorName || comment.authorToken,
    createdAt: new Date().toISOString(),
  };
  const list = map.get(itemId) ?? [];
  list.push(created);
  map.set(itemId, list);
  return created;
}

export function memoryDeleteComment(
  itemId: number,
  commentId: number,
  requesterToken: string,
): void {
  const map = ensureCommentMemory();
  const list = map.get(itemId);
  if (!list) throw new StoreError("not_found", `comment ${commentId} does not exist`);
  const idx = list.findIndex((c) => c.id === commentId);
  if (idx === -1) throw new StoreError("not_found", `comment ${commentId} does not exist`);
  const target = list[idx];
  // need item owner check; item may be in memory
  const item = ensureMemory().get(itemId);
  const isAuthor = requesterToken && requesterToken === target.authorToken;
  const isOwner = requesterToken && item && requesterToken === item.ownerToken;
  if (!isAuthor && !isOwner) {
    throw new StoreError("not_owner", "you cannot delete this comment");
  }
  list.splice(idx, 1);
  map.set(itemId, list);
}
