/**
 * Bring the database schema up to date.
 *
 * `bun run build` and `bun run dev` both call this before the app starts, so a
 * reset or restored database cannot leave the app on an old table — for
 * example a one-photo `item_images` without `id` and `position`, which makes
 * every board read fail with P2022.
 *
 * Every file in `prisma/sql` is written to be safe to run twice, and the order
 * below is explicit: the table must exist before its columns are widened.
 */

import "dotenv/config";
import { readFileSync } from "node:fs";
import { Client } from "pg";

const FILES = ["item-images.sql", "item-images-multi.sql", "messages-item.sql"];

const url = (process.env.DATABASE_URL ?? "").trim();
if (!url) {
  console.log("db-setup: DATABASE_URL is not set, skipping the schema step");
  process.exit(0);
}

function hostOf(connectionString: string): string {
  try {
    return new URL(connectionString).hostname;
  } catch {
    return "";
  }
}

// A missing or unreachable database is not a reason to block `bun run dev`:
// the board falls back to the committed snapshot. Only a reachable database
// with the wrong schema should stop the start-up.
const UNREACHABLE_CODES = new Set([
  "ENOTFOUND",
  "EAI_AGAIN",
  "ECONNREFUSED",
  "ECONNRESET",
  "ETIMEDOUT",
  "EHOSTUNREACH",
  "ENETUNREACH",
  "28P01",
  "3D000",
]);

const client = new Client({ connectionString: url });

try {
  await client.connect();
  for (const name of FILES) {
    await client.query(readFileSync(`prisma/sql/${name}`, "utf8"));
    console.log(`db-setup: applied prisma/sql/${name}`);
  }

  // The one thing the app cannot run without: five ordered photos per report.
  const { rows } = await client.query<{
    has_id: boolean;
    has_position: boolean;
    has_order_index: boolean;
  }>(
    `SELECT
       EXISTS (SELECT 1 FROM information_schema.columns
                WHERE table_name = 'item_images' AND column_name = 'id') AS has_id,
       EXISTS (SELECT 1 FROM information_schema.columns
                WHERE table_name = 'item_images' AND column_name = 'position') AS has_position,
       EXISTS (SELECT 1 FROM pg_indexes
                WHERE tablename = 'item_images'
                  AND indexname = 'item_images_item_position_key') AS has_order_index`,
  );
  const state = rows[0];
  if (!state?.has_id || !state?.has_position || !state?.has_order_index) {
    console.error("db-setup: item_images is still the one-photo table", state);
    process.exitCode = 1;
  } else {
    console.log("db-setup: item_images supports five ordered photos");
  }
} catch (error) {
  const code = (error as NodeJS.ErrnoException).code;
  const host = hostOf(url);
  if (code && UNREACHABLE_CODES.has(code)) {
    console.warn(
      `db-setup: cannot reach the database${host ? ` at ${host}` : ""} (${code}). ` +
        "Skipping the schema step; the board will use the snapshot fallback.",
    );
  } else {
    console.error(`db-setup: ${(error as Error).message}`);
    process.exitCode = 1;
  }
} finally {
  await client.end().catch(() => undefined);
}
