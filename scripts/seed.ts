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
const MANUAL_SETVAL =
  "  or run it by hand: select setval(pg_get_serial_sequence('items', 'id'), coalesce((select max(id) from items), 0) + 1, false);"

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

  const next = await setSequence(url, key);
  if (next === null) return 1;

  console.log();
  console.log(`id sequence resumes at ${next} — the next report gets that id.`);
  return 0;
}

/**
 * The fixture is written with its own ids, which leaves items_id_seq at 1: the
 * browser's next insert would ask for id 1 and collide with row 1 (23505).
 * PostgREST cannot run setval, so schema.sql wraps it in a function and this
 * calls it through /rest/v1/rpc — after every run, present rows or not, because
 * a project can get the table right and the sequence wrong.
 */
async function setSequence(url: string, key: string): Promise<number | null> {
  const headers = {
    apikey: key,
    Authorization: `Bearer ${key}`,
    "Content-Type": "application/json",
  };

  let response: Response;
  try {
    response = await fetch(`${url}/rest/v1/rpc/set_items_sequence`, {
      method: "POST",
      headers,
      body: "{}",
    });
  } catch (error) {
    console.error(`could not reach the sequence helper: ${(error as Error).message}`);
    console.error(MANUAL_SETVAL);
    return null;
  }

  const text = (await response.text()).trim();
  if (!response.ok) {
    console.error(`could not move the id sequence: HTTP ${response.status} ${text}`);
    if (response.status === 404) {
      console.error("  re-run supabase/schema.sql: this project has no set_items_sequence() yet.");
    }
    console.error(MANUAL_SETVAL);
    return null;
  }

  const next = Number(text);
  if (!Number.isInteger(next)) {
    console.error(`the sequence helper answered something unexpected: ${text}`);
    return null;
  }
  return next;
}

process.exit(await main());
