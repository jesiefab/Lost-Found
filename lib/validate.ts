/**
 * Field rules shared by insert and update, so both stores reject the same bad
 * input with the same message instead of each inventing its own rules.
 */

import {
  KINDS,
  MAX_PHOTOS,
  STATUSES,
  type Item,
  type ItemKind,
  type ItemStatus,
} from "./dsa/types";
import { StoreError } from "./store/types";

/**
 * Client-editable columns. `id`, `created_at`, `owner_token` and `is_sample`
 * are deliberately absent: ownership is proven, not asserted, and sample rows
 * are cleared by an explicit action rather than a PATCH.
 */
export const EDITABLE_FIELDS = [
  "kind",
  "title",
  "description",
  "category",
  "location",
  "status",
  "reporter",
  "tags",
] as const;

export const MAX_IMAGE_BYTES = 4 * 1024 * 1024;
export const MAX_TITLE = 160;
export const MAX_TEXT = 2000;
export const MAX_COMMENT = 1000;
export const MAX_MESSAGE = 2000;

/** Clean fields still in column (snake_case) form. */
export type CleanFields = {
  kind?: ItemKind;
  title?: string;
  description?: string;
  category?: string;
  location?: string;
  date_iso?: string;
  status?: ItemStatus;
  reporter?: string;
  tags?: string[];
};

export function validateCommentBody(value: unknown): string {
  if (typeof value !== "string") throw new StoreError("validation", "body must be text");
  const trimmed = value.trim();
  if (!trimmed) throw new StoreError("validation", "comment cannot be empty");
  if (trimmed.length > MAX_COMMENT) {
    throw new StoreError("validation", `comment is longer than ${MAX_COMMENT} characters`);
  }
  return trimmed;
}

export function validateMessageBody(value: unknown): string {
  if (typeof value !== "string") throw new StoreError("validation", "message must be text");
  const trimmed = value.trim();
  if (!trimmed) throw new StoreError("validation", "message cannot be empty");
  if (trimmed.length > MAX_MESSAGE) {
    throw new StoreError("validation", `message is longer than ${MAX_MESSAGE} characters`);
  }
  return trimmed;
}

export function normalizeTags(value: unknown): string[] {
  if (value === null || value === undefined) return [];
  let raw: unknown[];
  if (typeof value === "string") raw = value.split(",");
  else if (Array.isArray(value)) raw = value;
  else throw new StoreError("validation", "tags must be a list of strings");

  const unique = new Set<string>();
  for (const tag of raw) {
    const text = String(tag).trim();
    if (!text) continue;
    if (text.length > 40) {
      throw new StoreError("validation", "a tag cannot be longer than 40 characters");
    }
    unique.add(text);
  }
  return [...unique];
}

function text(value: unknown, field: string, limit = MAX_TEXT): string {
  if (value === null || value === undefined) return "";
  if (typeof value !== "string") throw new StoreError("validation", `${field} must be text`);
  const trimmed = value.trim();
  if (trimmed.length > limit) {
    throw new StoreError("validation", `${field} is longer than ${limit} characters`);
  }
  return trimmed;
}

function isoDate(value: unknown): string {
  const raw = String(value ?? "").trim();
  if (!raw) throw new StoreError("validation", "date_iso is required");
  const shape = /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw);
  if (!shape) throw new StoreError("validation", "date_iso must be a date like 2026-11-23");
  const parsed = new Date(`${raw}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== raw) {
    throw new StoreError("validation", "date_iso must be a date like 2026-11-23");
  }
  return raw;
}

const IMAGE_DATA_URL = /^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/=\s]+)$/;

/** A photo arrives as a data URL, already shrunk by the browser. */
export function parseImage(value: unknown): { mime: string; bytes: Uint8Array } | null {
  if (value === null || value === undefined || value === "") return null;
  if (typeof value !== "string") {
    throw new StoreError("validation", "image must be a data URL string");
  }
  const match = IMAGE_DATA_URL.exec(value.trim());
  if (!match) {
    throw new StoreError("validation", "image must be a PNG, JPEG or WebP data URL");
  }
  const bytes = new Uint8Array(Buffer.from(match[2], "base64"));
  if (bytes.byteLength === 0) throw new StoreError("validation", "image is empty");
  if (bytes.byteLength > MAX_IMAGE_BYTES) {
    throw new StoreError("validation", "image is larger than 4 MB");
  }
  return { mime: match[1], bytes };
}

/**
 * One entry of a report's photo list: fresh bytes from the browser, or a photo
 * the report already has (so an edit can keep it without re-encoding it).
 */
export type ParsedPhoto =
  | { kind: "new"; mime: string; bytes: Uint8Array }
  | { kind: "existing"; position: number };

const EXISTING_PHOTO = /^\/api\/items\/(\d+)\/image\/(\d+)$/;

/**
 * Clean a report's photo list. A data URL is new bytes; a URL under the same
 * report is a photo to keep. At most five survive, and one report cannot point
 * at another report's photo.
 */
export function parseImages(value: unknown, itemId: number): ParsedPhoto[] {
  if (value === null || value === undefined || value === "") return [];
  const list = Array.isArray(value) ? value : [value];
  if (list.length > MAX_PHOTOS) {
    throw new StoreError("validation", `a report can have at most ${MAX_PHOTOS} photos`);
  }

  const photos: ParsedPhoto[] = [];
  for (const entry of list) {
    if (typeof entry === "string") {
      const kept = EXISTING_PHOTO.exec(entry.trim());
      if (kept) {
        if (Number(kept[1]) !== itemId) {
          throw new StoreError("validation", "a photo can only be kept on its own report");
        }
        const position = Number(kept[2]);
        if (!photos.some((photo) => photo.kind === "existing" && photo.position === position)) {
          photos.push({ kind: "existing", position });
        }
        continue;
      }
    }
    const parsed = parseImage(entry);
    if (parsed) photos.push({ kind: "new", mime: parsed.mime, bytes: parsed.bytes });
  }
  return photos;
}

/** Clean a partial update. Unknown or non-editable fields are refused. */
export function validatePatch(changes: unknown): CleanFields {
  if (!changes || typeof changes !== "object" || Array.isArray(changes)) {
    throw new StoreError("validation", "changes must be an object");
  }

  const clean: CleanFields = {};
  for (const [field, value] of Object.entries(changes as Record<string, unknown>)) {
    if (!(EDITABLE_FIELDS as readonly string[]).includes(field)) {
      throw new StoreError("validation", `${field} is not an editable field`);
    }
    switch (field) {
      case "kind":
        if (!KINDS.includes(value as ItemKind)) {
          throw new StoreError("validation", "kind must be 'lost' or 'found'");
        }
        clean.kind = value as ItemKind;
        break;
      case "status":
        if (!STATUSES.includes(value as ItemStatus)) {
          throw new StoreError("validation", "status must be 'open', 'claimed' or 'returned'");
        }
        clean.status = value as ItemStatus;
        break;
      case "tags":
        clean.tags = normalizeTags(value);
        break;
      case "title":
        clean.title = text(value, field, MAX_TITLE);
        break;
      default:
        clean[field as "description" | "category" | "location" | "reporter"] = text(value, field);
    }
  }

  if (clean.title !== undefined && !clean.title) {
    throw new StoreError("validation", "title cannot be empty");
  }
  return clean;
}

/** Clean a whole record. Same rules as an update, plus the required parts. */
export function validateNew(fields: unknown): CleanFields {
  if (!fields || typeof fields !== "object" || Array.isArray(fields)) {
    throw new StoreError("validation", "fields must be an object");
  }
  const { date_iso, ...rest } = fields as Record<string, unknown>;
  const clean = validatePatch(rest);
  if (clean.kind === undefined) {
    throw new StoreError("validation", "kind is required ('lost' or 'found')");
  }
  clean.date_iso =
    date_iso === null || date_iso === undefined || String(date_iso).trim() === ""
      ? new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Manila" }).format(new Date())
      : isoDate(date_iso);
  if (!clean.title) throw new StoreError("validation", "title is required");
  if (clean.description === undefined) clean.description = "";
  if (clean.category === undefined) clean.category = "other";
  if (clean.location === undefined) clean.location = "";
  if (clean.status === undefined) clean.status = "open";
  if (clean.reporter === undefined) clean.reporter = "";
  if (clean.tags === undefined) clean.tags = [];
  return clean;
}

/** The editable view of an Item, for validateNew on an insert. */
export function fieldsOf(item: Item): Record<string, unknown> {
  return {
    kind: item.kind,
    title: item.title,
    description: item.description,
    category: item.category,
    location: item.location,
    date_iso: item.dateIso,
    status: item.status,
    reporter: item.reporter,
    tags: item.tags,
  };
}

/** Apply cleaned columns back onto an Item (the in-memory snapshot store). */
export function applyCleanFields(item: Item, clean: CleanFields): Item {
  return {
    ...item,
    kind: clean.kind ?? item.kind,
    title: clean.title ?? item.title,
    description: clean.description ?? item.description,
    category: clean.category ?? item.category,
    location: clean.location ?? item.location,
    dateIso: clean.date_iso ?? item.dateIso,
    status: clean.status ?? item.status,
    reporter: clean.reporter ?? item.reporter,
    tags: clean.tags ?? item.tags,
    tokens: [],
  };
}
