#!/usr/bin/env bun
/**
 * Push the committed fixture into Supabase as sample rows.
 *
 *   bun run seed
 *
 * The fixture is the source of truth now; this script only copies it, keeping
 * the ids, so the offline demo and the deployed board answer the same queries
 * identically. It needs SUPABASE_URL and SUPABASE_SECRET_KEY (or the older
 * SUPABASE_SERVICE_ROLE_KEY) in the environment — bun reads `.env`.
 */

import { readFileSync } from "node:fs";
import { join } from "node:path";

const SNAPSHOT = join(process.cwd(), "data", "snapshot.json");
const CHUNK = 100;

type Row = Record<string, unknown> & { id: number };

async function main(): Promise<number> {
  const payload = JSON.parse(readFileSync(SNAPSHOT, "utf8")) as { count: number; rows: Row[] };
  const rows = payload.rows;
  if (rows.length !== payload.count) {
    console.error(`snapshot count ${payload.count} does not match its ${rows.length} rows`);
    return 1;
  }

  const url = (process.env.SUPABASE_URL ?? "").trim();
  const key = (
    process.env.SUPABASE_SECRET_KEY ??
    process.env.SUPABASE_SERVICE_ROLE_KEY ??
    ""
  ).trim();
  if (!url || !key) {
    console.error(
      "SUPABASE_URL and SUPABASE_SECRET_KEY (or SUPABASE_SERVICE_ROLE_KEY) must be set to push.",
    );
    return 2;
  }

  const headers = {
    apikey: key,
    Authorization: `Bearer ${key}`,
    "Content-Type": "application/json",
  };

  const existingResponse = await fetch(`${url}/rest/v1/items?select=id&is_sample=eq.true`, {
    headers,
  });
  if (!existingResponse.ok) {
    console.error(`could not read existing sample rows: HTTP ${existingResponse.status}`);
    return 1;
  }
  const existing = (await existingResponse.json()) as { id: number }[];

  if (existing.length === rows.length) {
    console.log(`sample rows already present (${existing.length}) — nothing to do.`);
  } else {
    if (existing.length) {
      console.log(`removing ${existing.length} existing sample rows...`);
      const cleared = await fetch(`${url}/rest/v1/items?is_sample=eq.true`, {
        method: "DELETE",
        headers,
      });
      if (!cleared.ok) {
        console.error(`could not clear sample rows: HTTP ${cleared.status}`);
        return 1;
      }
    }

    for (let start = 0; start < rows.length; start += CHUNK) {
      const chunk = rows.slice(start, start + CHUNK);
      const response = await fetch(`${url}/rest/v1/items`, {
        method: "POST",
        headers: { ...headers, Prefer: "return=minimal" },
        body: JSON.stringify(chunk),
      });
      if (!response.ok) {
        console.error(`insert failed at row ${start + 1}: HTTP ${response.status}`);
        console.error(await response.text());
        return 1;
      }
      console.log(`  inserted ${Math.min(start + CHUNK, rows.length)}/${rows.length}`);
    }
  }

  console.log();
  console.log("Move the sequence past the seed, once, in the Supabase SQL editor:");
  console.log("  select setval(pg_get_serial_sequence('items', 'id'), (select max(id) from items));");
  return 0;
}

process.exit(await main());
