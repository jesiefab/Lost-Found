/**
 * The seam between the algorithms and wherever the rows live.
 *
 * One error type, carrying the HTTP status the route should answer with, so
 * `app/api/**` has a single `catch` and one mapping instead of a hierarchy.
 */

import type { Item } from "../dsa/types";

export type StoreCode =
  | "validation"
  | "not_owner"
  | "not_found"
  | "read_only"
  | "unavailable"
  | "query";

const STATUS_BY_CODE: Record<StoreCode, number> = {
  validation: 400,
  not_owner: 403,
  not_found: 404,
  read_only: 503,
  unavailable: 503,
  query: 500,
};

const READ_ONLY_HINT = "the board is running from the committed snapshot, which is read-only";
const UNKNOWN_HINT =
  "the write may have reached the database before the connection dropped; reload once the database answers";

export class StoreError extends Error {
  readonly code: StoreCode;
  readonly status: number;
  /** True only for the write that tripped the failure. */
  readonly outcomeUnknown: boolean;
  readonly hint: string;

  constructor(code: StoreCode, message: string, options: { outcomeUnknown?: boolean } = {}) {
    super(message);
    this.name = "StoreError";
    this.code = code;
    this.status = STATUS_BY_CODE[code];
    this.outcomeUnknown = options.outcomeUnknown ?? false;
    this.hint = code === "read_only" ? (this.outcomeUnknown ? UNKNOWN_HINT : READ_ONLY_HINT) : "";
  }
}

/** What the badge and the panel report: this response's source, not a process. */
export type StoreState = {
  source: "prisma" | "snapshot";
  writable: boolean;
  degraded: boolean;
  reason: string;
  rows?: number;
  snapshot?: { seed_version: string; count: number; sha256: string };
};

export type BoardRead = { items: Item[]; board: StoreState };

/** One attached photo's bytes, as both stores store and return them. */
export type PhotoBytes = { mime: string; data: Uint8Array };
