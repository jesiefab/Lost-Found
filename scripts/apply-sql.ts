/**
 * Run one .sql file against DATABASE_URL.
 *
 *   bun scripts/apply-sql.ts prisma/sql/item-images.sql
 *
 * Kept separate from `prisma db push` so a schema addition cannot also touch
 * tables nobody asked about.
 */

import "dotenv/config";
import { readFileSync } from "node:fs";
import { Client } from "pg";

const file = process.argv[2];
const url = (process.env.DATABASE_URL ?? "").trim();

if (!file) {
  console.error("usage: bun scripts/apply-sql.ts <file.sql>");
  process.exit(1);
}
if (!url) {
  console.error("DATABASE_URL is not set");
  process.exit(1);
}

const client = new Client({ connectionString: url });
await client.connect();
try {
  await client.query(readFileSync(file, "utf8"));
  console.log(`applied ${file}`);
} finally {
  await client.end();
}
