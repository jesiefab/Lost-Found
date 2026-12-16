# Lost & Found

A lost-and-found board where the search index is the point, not decoration.

## What it is

Lost & Found is a web lost-and-found board for a class, organization, or campus community. People post items they lost or found. Other people search the board to get them back. The board keeps 500 sample rows for demos.

The project exists to make search visible. A board with hundreds of posts is unusable without search, and search without an index is a linear scan of every record. The system stores each post in an AVL-balanced binary search tree keyed by date and in an inverted index of terms backed by a prefix trie. Every query runs twice: once through the index and once by scanning the whole board. The two result sets are compared. The work each path did is counted on screen.

Users work through a browser: search bar, autocomplete, category/status/date filters, result cards, report form, photos, comments, and a notification bell. The data structures and algorithms are demonstrated by a working GUI, not by console output.

## Features (current)

- Public board: browse, search, filter, view photos.
- Report an item: sign in with a `@g.msuiit.edu.ph` Google account. The reporter's Google id is stored as the owner.
- Edit or delete your own report. Upload up to 5 photos per report.
- "I think this is mine": notifies the reporter. It does not change the status. One notice per person per item.
- Mark an item as returned.
- Comments on a report. The reporter is notified of new comments.
- Private messages between users, with an inbox and unread count.
- Notification bell with unread count.
- Sample data: 500 rows, each with a placeholder photo. One click clears all sample rows.
- Offline demo: `STORE=snapshot` runs with no network. Reads fall back to the committed fixture when the database is unreachable.
- Banner image at the top of the board.

## Item status

Only two values: `open` and `returned`. Older rows that said `claimed` are treated as `open`.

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

## Operations and endpoints

| Operation | Endpoint |
| --- | --- |
| Retrieve / search | `GET /api/search?q=&category=&status=&from=&to=` |
| Autocomplete | `GET /api/suggest?prefix=` |
| Equality audit (50 queries) | `GET /api/audit` |
| Store health | `GET /api/health` |
| Insert (report) | `POST /api/items` (requires Google sign-in) |
| Get one item | `GET /api/items/[id]` |
| Update | `PATCH /api/items/[id]` (owner only) |
| Delete | `DELETE /api/items/[id]` (owner only) |
| Claim notice | `POST /api/items/[id]/claim` |
| Comments list / add | `GET` / `POST /api/items/[id]/comments` |
| Delete comment | `DELETE /api/items/[id]/comments/[commentId]` |
| Photo (first) | `GET /api/items/[id]/image` |
| Photo (by index) | `GET /api/items/[id]/image/[index]` |
| My reports | `GET /api/items/mine` |
| Clear sample rows | `DELETE /api/samples` |
| Notifications | `GET /api/notifications` |
| Messages | `GET` / `POST /api/messages`, `GET /api/messages/[token]` |

Writes use the signed-in Google session. There is no `X-Owner-Token` header.

## Running it

```bash
bun install
bun run dev        # http://127.0.0.1:3000
bun run build      # production build + type check (runs prisma generate and db setup)
bun run typecheck
bun run seed       # push the committed fixture into the database as sample rows
bun run check:snapshot   # verifies data/snapshot.json and prints its index properties
```

`STORE=snapshot bun run dev` runs the offline demo: no network calls, rows served from the committed `data/snapshot.json`, writes kept in memory and lost on restart.

The app reads the board from Postgres through Prisma and falls back to the committed 500-row snapshot, per request, when the database does not answer. The source badge says which one answered. Reads degrade; writes do not. While the fallback is in play a write is refused with `outcome_unknown`, because the database may already hold it.

The database schema is brought up to date automatically: `bun run dev` and `bun run build` run `scripts/db-setup.ts` first.

## Configuration

These live in `.env`, which bun reads and git ignores. Never put them in the browser.

| Variable | Used by | Purpose |
| --- | --- | --- |
| `DATABASE_URL` | the app, `bun run seed`, `bun run db:setup` | Postgres connection string used by Prisma |
| `AUTH_SECRET` | the app (NextAuth) | Secret for signing sessions |
| `GOOGLE_CLIENT_ID` | the app (NextAuth) | Google OAuth client id |
| `GOOGLE_CLIENT_SECRET` | the app (NextAuth) | Google OAuth client secret |
| `STORE=snapshot` | the app | run entirely from the committed fixture, no network calls |

Create the tables once with `prisma migrate dev` (or `prisma db push`) using `prisma/schema.prisma`; `bun run seed` then copies the fixture in with its ids intact and moves the id sequence past them so the next report gets a free id instead of colliding with row 1.

Google sign-in is restricted to `@g.msuiit.edu.ph` accounts. Create the OAuth client in Google Cloud with redirect URIs `http://localhost:3000/api/auth/callback/google` and the production URL plus `/api/auth/callback/google`.

## Sample data and images

`data/snapshot.json` holds 500 sample rows (ids 1-500). Each row has one placeholder photo in `data/sample-images/{id}.svg`. `bun run seed` inserts the rows and their photos. `bun run check:snapshot` verifies the count, ids, fields, and digest.

## Stack

Next.js (App Router) + TypeScript, Tailwind CSS, Postgres via Prisma, NextAuth (Google). All structures and algorithms live in `lib/dsa/` as plain TypeScript, server-side only. The browser holds no index and no corpus.

## Docs

- `docs/superpowers/specs/2026-11-23-lost-and-found-design.md` — original design (revised; see its revision notes).
- `docs/superpowers/specs/2026-12-04-msuiit-auth-design.md` — Google sign-in design.