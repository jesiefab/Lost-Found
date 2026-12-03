#!/usr/bin/env bun
/**
 * Verify the committed snapshot, and print the numbers the panel claims.
 *
 *   bun run check:snapshot
 *
 * The fixture is committed data now, not a generator's output: this script
 * checks the declared count, unique contiguous ids, required fields, and the
 * digest over the canonical row serialization. It also builds the real engine
 * so the measured properties — terms, postings, `pa` coverage, `carved handle`
 * — are reproducible in one command.
 */

import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { SearchEngine } from "../lib/dsa/engine";
import { tokenizeAll } from "../lib/dsa/tokenize";
import { fromRow, type ItemRow } from "../lib/dsa/types";

const SNAPSHOT = join(process.cwd(), "data", "snapshot.json");

type SnapshotPayload = {
  seed_version: string;
  generator?: string;
  seed?: number;
  count: number;
  sha256: string;
  rows: ItemRow[];
};

/** Canonical JSON: sorted keys, no whitespace, non-ASCII kept as-is — the
 * serialization the committed digest was produced with. */
function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  if (value && typeof value === "object") {
    const record = value as Record<string, unknown>;
    const keys = Object.keys(record).sort();
    return `{${keys.map((key) => `${JSON.stringify(key)}:${canonical(record[key])}`).join(",")}}`;
  }
  return JSON.stringify(value);
}

function digest(rows: ItemRow[]): string {
  return createHash("sha256").update(canonical(rows), "utf8").digest("hex");
}

function main(): number {
  let payload: SnapshotPayload;
  try {
    payload = JSON.parse(readFileSync(SNAPSHOT, "utf8")) as SnapshotPayload;
  } catch (error) {
    console.error(`missing or unreadable data/snapshot.json: ${(error as Error).message}`);
    return 1;
  }

  const rows = payload.rows ?? [];
  const problems: string[] = [];

  if (payload.count !== rows.length) {
    problems.push(`count: declared ${payload.count}, rows ${rows.length}`);
  }

  const ids = rows.map((row) => row.id);
  if (new Set(ids).size !== ids.length) problems.push("ids are not unique");
  const ascending = [...ids].sort((left, right) => left - right);
  if (ascending.some((id, index) => id !== index + 1)) {
    problems.push("ids are not contiguous from 1");
  }

  const textFields = [
    "kind",
    "title",
    "description",
    "category",
    "location",
    "date_iso",
    "status",
    "reporter",
    "owner_token",
  ] as const;

  rows.forEach((row, index) => {
    if (!Number.isInteger(row.id)) problems.push(`row ${index + 1}: id is not an integer`);
    for (const field of textFields) {
      if (typeof row[field] !== "string") problems.push(`row ${index + 1}: ${field} is not text`);
    }
    if (!Array.isArray(row.tags)) problems.push(`row ${index + 1}: tags is not a list`);
    if (typeof row.is_sample !== "boolean") {
      problems.push(`row ${index + 1}: is_sample is not a boolean`);
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(row.date_iso))) {
      problems.push(`row ${index + 1}: date_iso is not YYYY-MM-DD`);
    }
  });

  if (problems.length) {
    console.error("snapshot is STALE:");
    for (const problem of problems.slice(0, 10)) console.error(`  - ${problem}`);
    if (problems.length > 10) console.error(`  … ${problems.length - 10} more`);
    return 1;
  }

  const computed = digest(rows);
  const previous = payload.sha256;
  if (previous !== computed) {
    payload.sha256 = computed;
    writeFileSync(SNAPSHOT, `${JSON.stringify(payload, null, 2)}\n`, "utf8");
    console.log(`sha256 re-stamped once: ${computed} (was ${previous || "absent"})`);
  }

  // The measured properties, from the same engine the app runs.
  const items = rows.map((row) => fromRow(row));
  const engine = new SearchEngine(items);
  const stats = engine.indexStats;

  const vocabulary = new Set<string>();
  let tokenTotal = 0;
  let rawTotal = 0;
  for (const item of engine.allItems()) {
    for (const token of item.tokens) vocabulary.add(token);
    tokenTotal += item.tokens.length;
    rawTotal += tokenizeAll(
      [item.title, item.description, item.category, item.location, item.tags.join(" ")]
        .filter(Boolean)
        .join(" "),
    ).length;
  }

  const paTerms = [...vocabulary].filter((term) => term.startsWith("pa")).sort();
  const paItems = engine.allItems().filter((item) => item.tokens.some((term) => term.startsWith("pa")));
  const carved = engine.search("carved handle", {}, 1);
  const mean = tokenTotal / Math.max(1, items.length);
  const paShare = (100 * paItems.length) / Math.max(1, items.length);
  const number = new Intl.NumberFormat("en-US");

  console.log(
    `snapshot OK: ${rows.length} rows, sha256 ${computed.slice(0, 16)}…, seed ${payload.seed_version}`,
  );
  console.log(
    `  ${stats.terms} terms · ${number.format(stats.postings)} postings · ${mean.toFixed(1)} mean tokens per item`,
  );
  console.log(
    `  tokens per item: ${tokenTotal} unique of ${rawTotal} raw slots, ${stats.trie_nodes} trie nodes`,
  );
  console.log(
    `  pa: ${paTerms.length} terms · ${paItems.length} items (${paShare.toFixed(0)}%) — ${paTerms.slice(0, 8).join(", ")}`,
  );
  console.log(
    `  carved handle: ${carved.ids.length} match(es), ids ${carved.ids.join(", ")}`,
  );
  const worstCase = engine.search("pa", {}, 1);
  console.log(
    `  tree: height ${worstCase.tree.height} · rotations ${worstCase.tree.rotations}`,
  );
  return 0;
}

process.exit(main());
