/**
 * Prisma over Postgres.
 *
 * Same contract as the previous Supabase REST module: every read/write goes
 * through here, everything is mapped onto `StoreError`, and a hung connection
 * is bounded so `readBoard` can fall back to the snapshot.
 */

import { PrismaClient } from "../generated/prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { fromRow, type Item, type ItemKind, type ItemRow, type ItemStatus } from "../dsa/types";
import { fieldsOf, validateNew, validatePatch } from "../validate";
import { StoreError } from "./types";

const TIMEOUT_MS = 5000;
const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: (process.env.DATABASE_URL ?? "").trim() }),
});

function describe(error: unknown): string {
  if (error instanceof Error) return error.message || error.name;
  return String(error);
}

function isUnavailable(error: unknown): boolean {
  const message = describe(error).toLowerCase();
  if (message.includes("timeout") || message.includes("timed out")) return true;
  const name = (error as { name?: unknown })?.name;
  if (typeof name === "string" && /prisma.*initialization|prisma.*rust|connection/i.test(name)) return true;
  const code = (error as { code?: unknown })?.code;
  if (typeof code === "string" && /^P10\d\d$/.test(code)) return true; // connection errors
  return false;
}

function toStoreError(error: unknown): StoreError {
  if (error instanceof StoreError) return error;
  const code = (error as { code?: unknown })?.code;
  const message = describe(error).slice(0, 240);

  if (isUnavailable(error)) {
    return new StoreError("unavailable", `database unreachable: ${describe(error)}`.slice(0, 240));
  }
  if (code === "P2025") {
    return new StoreError("not_found", message || "record not found");
  }
  if (code === "P2002" || code === "P2003") {
    return new StoreError("validation", message || "rejected by the database");
  }
  if (typeof code === "string" && code.startsWith("P2")) {
    return new StoreError("query", `query error ${code}: ${message}`.slice(0, 240));
  }
  return new StoreError("unavailable", `database error: ${message}`.slice(0, 240));
}

async function run<T>(promise: Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error("database request timed out")), TIMEOUT_MS);
  });
  try {
    return await Promise.race([promise, timeout]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

function toRow(prismaItem: {
  id: bigint;
  kind: string;
  title: string;
  description: string;
  category: string;
  location: string;
  dateIso: Date;
  status: string;
  reporter: string;
  tags: unknown;
  ownerToken: string;
  isSample: boolean;
}): ItemRow {
  let tags: unknown = prismaItem.tags ?? [];
  if (typeof tags === "string") {
    try {
      tags = JSON.parse(tags);
    } catch {
      tags = [tags];
    }
  }
  return {
    id: Number(prismaItem.id),
    kind: prismaItem.kind as ItemKind,
    title: prismaItem.title,
    description: prismaItem.description,
    category: prismaItem.category,
    location: prismaItem.location,
    date_iso: prismaItem.dateIso.toISOString().slice(0, 10),
    status: prismaItem.status as ItemStatus,
    reporter: prismaItem.reporter,
    tags: Array.isArray(tags) ? tags.map((tag) => String(tag)) : [],
    is_sample: prismaItem.isSample,
    owner_token: prismaItem.ownerToken,
  };
}

function prismaToItem(prismaItem: Parameters<typeof toRow>[0]): Item {
  return fromRow(toRow(prismaItem));
}

export function credentials(): { url: string; key: string } {
  return { url: (process.env.DATABASE_URL ?? "").trim(), key: "" };
}

export function isConfigured(): boolean {
  return Boolean((process.env.DATABASE_URL ?? "").trim());
}

export async function listItems(): Promise<Item[]> {
  try {
    const rows = await run(prisma.item.findMany({ orderBy: { id: "asc" } }));
    return rows.map((row) => prismaToItem(row));
  } catch (error) {
    throw toStoreError(error);
  }
}

export async function getItem(itemId: number): Promise<Item | null> {
  try {
    const row = await run(prisma.item.findUnique({ where: { id: BigInt(itemId) } }));
    return row ? prismaToItem(row) : null;
  } catch (error) {
    throw toStoreError(error);
  }
}

export async function insertItem(item: Item): Promise<Item> {
  if (!item.ownerToken) throw new StoreError("validation", "owner_token is required");
  const clean = validateNew(fieldsOf(item));
  try {
    const created = await run(
      prisma.item.create({
        data: {
          kind: clean.kind!,
          title: clean.title!,
          description: clean.description ?? "",
          category: clean.category ?? "other",
          location: clean.location ?? "",
          dateIso: new Date(`${clean.date_iso}T00:00:00Z`),
          status: clean.status ?? "open",
          reporter: clean.reporter ?? "",
          tags: clean.tags ?? [],
          ownerToken: item.ownerToken,
          isSample: item.isSample,
        },
      }),
    );
    return prismaToItem(created);
  } catch (error) {
    throw toStoreError(error);
  }
}

export async function updateItem(
  itemId: number,
  changes: unknown,
  ownerToken: string,
): Promise<Item> {
  let row;
  try {
    row = await run(prisma.item.findUnique({ where: { id: BigInt(itemId) } }));
  } catch (error) {
    throw toStoreError(error);
  }
  if (!row) throw new StoreError("not_found", `item ${itemId} does not exist`);
  if (!ownerToken || ownerToken !== (row.ownerToken ?? "")) {
    throw new StoreError("not_owner", "owner token does not match this item");
  }
  const clean = validatePatch(changes);
  if (Object.keys(clean).length === 0) return prismaToItem(row);

  const data: Record<string, unknown> = {};
  if (clean.kind !== undefined) data.kind = clean.kind;
  if (clean.title !== undefined) data.title = clean.title;
  if (clean.description !== undefined) data.description = clean.description;
  if (clean.category !== undefined) data.category = clean.category;
  if (clean.location !== undefined) data.location = clean.location;
  if (clean.date_iso !== undefined) data.dateIso = new Date(`${clean.date_iso}T00:00:00Z`);
  if (clean.status !== undefined) data.status = clean.status;
  if (clean.reporter !== undefined) data.reporter = clean.reporter;
  if (clean.tags !== undefined) data.tags = clean.tags;

  try {
    const updated = await run(
      prisma.item.update({
        where: { id: BigInt(itemId) },
        data,
      }),
    );
    return prismaToItem(updated);
  } catch (error) {
    // fallback if composite where not supported? it is. But handle not found.
    throw toStoreError(error);
  }
}

export async function deleteItem(itemId: number, ownerToken: string): Promise<Item> {
  let row;
  try {
    row = await run(prisma.item.findUnique({ where: { id: BigInt(itemId) } }));
  } catch (error) {
    throw toStoreError(error);
  }
  if (!row) throw new StoreError("not_found", `item ${itemId} does not exist`);
  if (!ownerToken || ownerToken !== (row.ownerToken ?? "")) {
    throw new StoreError("not_owner", "owner token does not match this item");
  }
  try {
    await run(prisma.item.delete({ where: { id: BigInt(itemId) } }));
  } catch (error) {
    throw toStoreError(error);
  }
  return prismaToItem(row);
}

export async function clearSamples(): Promise<number> {
  try {
    const count = await run(prisma.item.count({ where: { isSample: true } }));
    if (count === 0) return 0;
    await run(prisma.item.deleteMany({ where: { isSample: true } }));
    return count;
  } catch (error) {
    throw toStoreError(error);
  }
}
