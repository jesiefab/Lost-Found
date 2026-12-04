#!/usr/bin/env bun
/**
 * Push the committed fixture into the database as sample rows.
 *
 *   bun run seed
 *
 * Uses Prisma ORM. Needs DATABASE_URL in the environment — bun reads `.env`.
 */

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { PrismaClient } from "../lib/generated/prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";

const SNAPSHOT = join(process.cwd(), "data", "snapshot.json");
const CHUNK = 100;

type Row = Record<string, unknown> & { id: number };

function makeClient(): PrismaClient {
  const url = (process.env.DATABASE_URL ?? "").trim();
  if (!url) {
    console.error("DATABASE_URL must be set to push.");
    process.exit(2);
  }
  return new PrismaClient({ adapter: new PrismaPg({ connectionString: url }) });
}

async function main(): Promise<number> {
  const prisma = makeClient();
  try {
    const payload = JSON.parse(readFileSync(SNAPSHOT, "utf8")) as { count: number; rows: Row[] };
    const rows = payload.rows;
    if (rows.length !== payload.count) {
      console.error(`snapshot count ${payload.count} does not match its ${rows.length} rows`);
      return 1;
    }

    const existing = await prisma.item.count({ where: { isSample: true } });

    if (existing === rows.length) {
      console.log(`sample rows already present (${existing}) — nothing to do.`);
    } else {
      if (existing) {
        console.log(`removing ${existing} existing sample rows...`);
        await prisma.item.deleteMany({ where: { isSample: true } });
      }

      for (let start = 0; start < rows.length; start += CHUNK) {
        const chunk = rows.slice(start, start + CHUNK);
        await prisma.item.createMany({
          data: chunk.map((r) => ({
            id: BigInt(r.id),
            kind: String(r.kind ?? "lost"),
            title: String(r.title ?? ""),
            description: String(r.description ?? ""),
            category: String(r.category ?? "other"),
            location: String(r.location ?? ""),
            dateIso: new Date(`${String(r.date_iso)}T00:00:00Z`),
            status: String(r.status ?? "open"),
            reporter: String(r.reporter ?? ""),
            tags: Array.isArray(r.tags) ? r.tags : [],
            ownerToken: String(r.owner_token ?? ""),
            isSample: Boolean(r.is_sample),
          })),
          skipDuplicates: true,
        });
        console.log(`  inserted ${Math.min(start + CHUNK, rows.length)}/${rows.length}`);
      }
    }

    await prisma.$executeRawUnsafe(
      "select setval(pg_get_serial_sequence('items', 'id'), coalesce((select max(id) from items), 0) + 1, false)",
    );
    const seqRows = (await prisma.$queryRawUnsafe(
      "select currval(pg_get_serial_sequence('items', 'id')) as v",
    )) as { v: bigint }[];
    // currval may not reflect setval with is_called false; compute next instead
    const maxRow = (await prisma.$queryRawUnsafe(
      "select coalesce(max(id), 0) + 1 as v from items",
    )) as { v: bigint }[];
    const next = Number(maxRow[0]?.v ?? 1);
    console.log();
    console.log(`id sequence resumes at ${next} — the next report gets that id.`);
    return 0;
  } finally {
    await prisma.$disconnect();
  }
}

process.exit(await main());
