# Lost & Found

A lost-and-found board where the search index is the point, not decoration.

## Project Description

Lost & Found is a web-based lost-and-found board for a class, organization, or campus community, where people post items they have lost or found and search the board to get them back. It solves the problem that a board with hundreds of posts is unusable without search, and that search without an index is just a linear scan of every record. The system keeps each post in an AVL-balanced binary search tree keyed by date and in an inverted index of terms backed by a prefix trie, supporting insertion, updating, deletion, newest-first browsing, date-range filtering, and prefix search. Every query is answered twice — once through the index and once by scanning the whole board — and the two result sets are compared, with the work each path did counted on screen. Users work through a browser interface with a search bar, autocomplete suggestions, category/status/date filters, result cards, and a report form, so the data structures and algorithms are demonstrated by a working GUI rather than by console output.

## Data structures and algorithms

| Requirement | Implementation | Location |
| --- | --- | --- |
| Tree (data structure) | AVL binary search tree keyed `(date_iso, id)` | `lib/dsa/bst.ts` |
| Array | Sorted posting lists `number[]` in the inverted index | `lib/dsa/inverted.ts` |
| Stack | Explicit stacks for iterative traversals | `lib/dsa/bst.ts`, `lib/dsa/trie.ts` |
| Binary search | `lowerBound` on posting lists for insert/remove | `lib/dsa/inverted.ts` |
| Linear search | Full scan with the same `startsWith` rule, run on every query as the equality check | `lib/dsa/engine.ts` |
| Tree traversals | Reverse in-order (= newest-first browse) and pruned date-range traversal | `lib/dsa/bst.ts` |
| Sorting | Insertion sort ranking, returning comparison and shift counts | `lib/dsa/rank.ts` |
| Prefix search | Trie walk to the prefix node, union of postings, AND across query tokens | `lib/dsa/trie.ts`, `lib/dsa/engine.ts` |

Linked lists, queues, and bubble sort are not used; insertion sort fulfils the sorting requirement.

## Operations

| Operation | Endpoint |
| --- | --- |
| Retrieve / search | `GET /api/search?q=&category=&status=&from=&to=` |
| Autocomplete | `GET /api/suggest?prefix=` |
| Equality audit (50 queries) | `GET /api/audit` |
| Store health | `GET /api/health` |
| Insert | `POST /api/items` |
| Update | `PATCH /api/items/[id]` |
| Delete | `DELETE /api/items/[id]` |
| Clear sample rows | `DELETE /api/samples` |

Writes carry an `X-Owner-Token` header; the server accepts a write only when it matches the row's token.

## Running it

```bash
bun install
bun run dev        # http://127.0.0.1:3000
bun run build      # production build + type check (runs prisma generate)
bun run typecheck
bun run seed       # push the committed fixture into the database as sample rows
bun run check:snapshot   # verifies data/snapshot.json and prints its index properties
```

`STORE=snapshot bun run dev` runs the offline demo: no network calls, rows served from the committed `data/snapshot.json`, writes kept in memory and lost on restart.

The app reads the board from the database through Prisma and falls back to the committed 500-row snapshot, per request, when the database does not answer. The source badge says which one answered. Reads degrade; writes do not — while the fallback is in play a write is refused with `outcome_unknown`, because the database may already hold it.

## Configuration

| Variable | Used by | Purpose |
| --- | --- | --- |
| `DATABASE_URL` | the app, `bun run seed` | Postgres connection string used by Prisma |
| `STORE=snapshot` | the app | run entirely from the committed fixture, no network calls |

These live in `.env`, which `bun` reads and git ignores — never in the browser. Create the table once with `prisma migrate dev` (or `prisma db push`) using `prisma/schema.prisma`; `bun run seed` then copies the fixture in with its ids intact and moves the id sequence past them so the next report gets a free id instead of colliding with row 1.

## Stack

Next.js (App Router) + TypeScript, Tailwind CSS, Postgres via Prisma. All structures and algorithms live in `lib/dsa/` as plain TypeScript, server-side only — the browser holds no index and no corpus.
