/**
 * Item: the one shape the table, the snapshot and the algorithms agree on.
 *
 * `tokens` is derived, never stored. It is filled once when a corpus loads
 * (`SearchEngine.add`), so the indexed path and the linear scan read the
 * identical list and cannot drift apart through a second tokenizer call.
 */

export const KINDS = ["lost", "found"] as const;
export type ItemKind = (typeof KINDS)[number];

export const STATUSES = ["open", "claimed", "returned"] as const;
export type ItemStatus = (typeof STATUSES)[number];

export type Item = {
  id: number;
  kind: ItemKind;
  title: string;
  description: string;
  category: string;
  location: string;
  dateIso: string;
  status: ItemStatus;
  reporter: string;
  tags: string[];
  isSample: boolean;
  ownerToken: string;
  /** Derived in memory at load. Not a column, not in the snapshot. */
  tokens: string[];
};

/** The database / snapshot shape: derived fields dropped, columns snake_case. */
export type ItemRow = {
  id: number;
  kind: ItemKind;
  title: string;
  description: string;
  category: string;
  location: string;
  date_iso: string;
  status: ItemStatus;
  reporter: string;
  tags: string[];
  is_sample: boolean;
  owner_token: string;
};

/** What the browser sees: no owner token and no derived tokens. */
export type PublicItem = Omit<ItemRow, "owner_token"> & { mine?: boolean };

export type Comment = {
  id: number;
  itemId: number;
  body: string;
  authorToken: string;
  authorName: string;
  createdAt: string;
};

export type NotificationType = "claim" | "comment";

export type Notification = {
  id: number;
  recipientToken: string;
  type: NotificationType;
  itemId: number;
  actorToken: string;
  actorName: string;
  message: string;
  read: boolean;
  createdAt: string;
};

export type PublicNotification = Omit<Notification, "recipientToken">;

export type Filters = {
  category?: string | null;
  status?: string | null;
  dateFrom?: string | null;
  dateTo?: string | null;
  sort?: "newest" | "oldest" | null;
};

/** One path's numbers. `diagnostics` are native to that path only. */
export type PathMetrics = {
  itemsExamined: number;
  computeMs: number;
  diagnostics: Record<string, number>;
};

export type SortStats = { comparisons: number; shifts: number };

export type IndexStats = {
  documents: number;
  terms: number;
  postings: number;
  trie_nodes: number;
  build_ms: number;
};

export type TreeStats = {
  height: number;
  rotations: number;
  nodes_visited: number | null;
  from: string | null;
  to: string | null;
};

export type SearchResult = {
  query: string;
  tokens: string[];
  mode: "search" | "browse";
  ids: number[];
  items: Item[];
  indexed: PathMetrics | null;
  linear: PathMetrics | null;
  equal: boolean | null;
  onlyIndexed: number[];
  onlyLinear: number[];
  corpusSize: number;
  indexStats: IndexStats;
  sort: SortStats | null;
  note: string;
  tree: TreeStats;
};

export type Suggestion = { term: string; df: number };

// -- the wire shape the panel reads (snake_case, numbers rounded) ----------

export type PathPayload = {
  items_examined: number;
  compute_ms: number;
  diagnostics: Record<string, number>;
};

export type SearchPayload = {
  query: string;
  tokens: string[];
  mode: "search" | "browse";
  note: string;
  corpus_size: number;
  count: number;
  ids: number[];
  items: PublicItem[];
  indexed: PathPayload | null;
  linear: PathPayload | null;
  ratio: { items: number | null; time: number | null };
  equal: boolean | null;
  mismatch: { only_indexed: number[]; only_linear: number[] };
  index_stats: IndexStats;
  sort: SortStats | null;
  tree: TreeStats;
};

export type AuditPayload = {
  ok: boolean;
  queries: number;
  compared: number;
  mismatches: {
    query: string;
    tokens: string[];
    only_indexed: number[];
    only_linear: number[];
  }[];
  corpus_size: number;
  index_stats: IndexStats;
};

// -- conversion ------------------------------------------------------------

function text(value: unknown): string {
  if (value === null || value === undefined) return "";
  return String(value);
}

export function withTokens(item: Item, tokens: string[]): Item {
  return { ...item, tokens };
}

/**
 * Everything the tokenizer reads. One function, both paths.
 *
 * Location is included so "gym" finds items left at the gym even when the
 * post itself never names the place.
 */
export function searchableText(item: Item): string {
  return [item.title, item.description, item.category, item.location, item.tags.join(" ")]
    .filter(Boolean)
    .join(" ");
}

export function toRow(item: Item): ItemRow {
  return {
    id: item.id,
    kind: item.kind,
    title: item.title,
    description: item.description,
    category: item.category,
    location: item.location,
    date_iso: item.dateIso,
    status: item.status,
    reporter: item.reporter,
    tags: [...item.tags],
    is_sample: item.isSample,
    owner_token: item.ownerToken,
  };
}

export function toPublic(item: Item): PublicItem {
  return {
    id: item.id,
    kind: item.kind,
    title: item.title,
    description: item.description,
    category: item.category,
    location: item.location,
    date_iso: item.dateIso,
    status: item.status,
    reporter: item.reporter,
    tags: [...item.tags],
    is_sample: item.isSample,
  };
}

export function fromRow(row: Partial<ItemRow> & { id: number | string }): Item {
  let tags: unknown = row.tags ?? [];
  if (typeof tags === "string") {
    try {
      tags = JSON.parse(tags);
    } catch {
      tags = [tags];
    }
  }
  return {
    id: Number(row.id),
    kind: (text(row.kind) || "lost") as ItemKind,
    title: text(row.title),
    description: text(row.description),
    category: text(row.category) || "other",
    location: text(row.location),
    dateIso: text(row.date_iso),
    status: (text(row.status) || "open") as ItemStatus,
    reporter: text(row.reporter),
    tags: Array.isArray(tags) ? tags.map((tag) => String(tag)) : [],
    isSample: Boolean(row.is_sample),
    ownerToken: text(row.owner_token),
    tokens: [],
  };
}
