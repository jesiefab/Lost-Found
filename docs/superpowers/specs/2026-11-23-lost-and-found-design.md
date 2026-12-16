# Lost & Found Board with a Real Search Index — Design

- Date: 2026-11-26
- Course: CCC121 (data structures & algorithms project)
- Stack: Next.js (App Router) + TypeScript, Postgres via Prisma, Tailwind CSS
- Status: implemented — revision 3 (2026-12-16)
- Revision 2 (2026-11-26): Python and Flask removed, one TypeScript runtime, binary search tree added.
- Revision 3 (2026-12-16): storage moved from Supabase REST to Prisma + Postgres; Google sign-in added (see `2026-12-04-msuiit-auth-design.md`); up to 5 photos per report; comments, private messages, and notifications added; item status reduced to `open` / `returned` (`claimed` removed — "I think this is mine" now sends a claim notice only); sample rows each carry a placeholder photo; banner added. The DSA layer (`lib/dsa/`) is unchanged.

## Intent and why

The problem is not "build a lost & found page." It is: **a board with 500 items is unusable without search, and search without an index is a linear scan.** The project exists to make that second half visible — the same query answered twice, once through an index and once by scanning everything, with the work counted on screen.

That is also why it was chosen over the alternatives. The rubric asks for one data structure and one search or sort algorithm doing real work. In most student apps those are decorative: an array would have done, and the tree is bolted on for the grade. Here the index is the product. Remove it and the feature is slower and visibly worse, which is the whole defense.

Who benefits, honestly: a class, org, or household group chat where "may nakakita ng payong?" is asked 200 messages too late. The friction is real but it is *community* friction, not personal daily friction. That trade was accepted because the grade — not adoption — is what this project is for.

## Scope

This revision changes the **stack**, not the feature. Every behaviour the previous spec defended is still here: the two search paths, the equality assertion, the measured panel, the snapshot fallback, shared rows, full CRUD.

### In scope

| Rubric bullet | Where it lives |
|---|---|
| Functional operations: insert / delete / update / retrieve | `POST /api/items`, `PATCH` + `DELETE /api/items/[id]`, `GET /api/search` — all through `lib/store` |
| At least one data structure | Inverted index (hash map), prefix trie, **AVL binary search tree** — `lib/dsa/` |
| At least one searching / sorting algorithm | BST search + pruned range traversal, binary search on posting lists, insertion-sort ranking, linear scan baseline, trie DFS |
| A working GUI | `app/page.tsx` + `components/` — search, filters, chips, result cards, report form, algorithms panel |
| Data search tree | The AVL BST keyed `(date_iso, id)`; in-order traversal *is* browse order, range queries are date filters |

### Out of scope

Roles, moderation queues, real-time push, a mobile app, multi-campus tenancy, a long-running server, a search library (no Lunr, no Fuse, no Postgres FTS), fuzzy typo correction, stemming. (Sign-in, image upload, and notifications were added in revision 3.)

### Removed in this revision

| Deleted | Replaced by |
|---|---|
| `requirements.txt`, `.python-version` | `package.json` + `bun.lock` (one runtime) |
| `api/index.py` (Flask: routes, `request.args`, `jsonify`, `errorhandler`, `after_request`, `send_from_directory`, the `_engine` cache) | `app/api/**/route.ts` — a route handler per endpoint; Next serves the page and assets |
| `dsa/*.py` (7 modules) | `lib/dsa/*.ts` (6 modules) — direct ports |
| `store/*.py` (4 modules, a `Protocol`, 6 exception classes, facade counters and locks) | `lib/store/{types,supabase,snapshot,index}.ts`, one `StoreError` |
| `public/index.html`, `public/app.js`, `public/styles.css` | `app/page.tsx`, `components/`, Tailwind compiled by `next build` |
| `src/input.css`, the `css`/`watch` npm scripts | `app/globals.css` |
| `scripts/seed.py` (deterministic generator) | `data/snapshot.json` as a committed fixture; `scripts/seed.ts` pushes it |
| `scripts/check_snapshot.py` | `scripts/check-snapshot.ts` |

Kept unchanged: `data/snapshot.json` (the rows), `supabase/schema.sql`, `tailwind.config.js` (content repointed), `.gitignore`.

## Goals

- Every rubric bullet observable in one screen, without opening a console.
- One query, two implementations of the *same* matching rule: indexed and linear, side by side, compared on items examined and median compute time.
- A structure that cannot be faked: writing an item must cost something the panel can see.
- **A public URL on Vercel** and **one shared board** — an item posted from a phone appears on the laptop, because rows live in Supabase rather than in one browser.
- **A demo the room cannot break**: with the wifi off and the database asleep, the app still serves the same 500 rows, the same five chips, and the same panel numbers, from the committed fixture. Deterministic data, no login, no scraped source.

## Anti-goals

These would mean the project is theater, even if it technically runs:

- A "search index" that in practice calls `text.includes(term)` over the list.
- Comparison numbers that are printed but not measured.
- Importing a search library and calling it "implemented."
- **The DSA in the browser.** The algorithms are server-side TypeScript in `lib/dsa/`. A client-side copy so the UI can feel instant is the same theater it always was — the page renders, it does not search.
- Two paths that implement slightly different matches, and a "same results" badge that is therefore only usually true.
- A fallback that rewrites the algorithm layer to work offline. If the DSA has to know where the rows came from, the seam is in the wrong place.
- A tree the feature would work without. The BST earns its place by owning browse order and date ranges, not by existing.

## Constraints

- **TypeScript for every structure and algorithm, non-negotiable — in `lib/`, never in a component.** A React component may call the engine; it may not implement any of it.
- Vercel runs the app as a **serverless function** with a read-only filesystem and no memory guaranteed between requests. So: no cached index, and anything that must survive a request lives in the database.
- **The demo must survive no wifi and a dead database.** `data/snapshot.json` is the fallback, served per request when Supabase does not answer.
- GUI required by the rubric; console output cannot be the only evidence.
- Mixed Filipino/English input is normal ("payong", "umbrella", "ID", "cellphone") — tokenization must not assume clean prose.

## Approaches considered

Five were shortlisted: a group availability finder (interval arrays, sweep/merge), a campus route planner (weighted graph, Dijkstra), a pantry expiry tracker (min-heap), a sari-sari credit ledger (hash map plus sorted array), and **lost & found with an inverted index — chosen**.

The availability finder was runner-up: the strongest structure-versus-naive contrast, but a week-grid UI plus interval edge cases is the likeliest half-working demo. The ledger lost because with 60 customers an array does everything the hash map does — the decorative-structure problem. Lost & found won because it is the only one where the rubric's two required halves are the same feature, and the only one where "why not just loop?" is answered by the running program rather than by confidence.

## Decided design

### Stack

- **Next.js App Router + TypeScript.** One `next build` produces the page, the components and the route handlers. Pin the current stable Next.js at install; no framework-specific tricks are relied on beyond route handlers and one server component.
- **Server-side search.** `GET /api/search` builds the engine from the rows and answers; the browser holds no index and no corpus. That is what makes the panel's numbers real rather than a client-side re-enactment.
- **Postgres via Prisma** (`@prisma/client` + `@prisma/adapter-pg`). Reads/writes go through `lib/store/prisma.ts`; a 5 s timeout bounds every call so `readBoard` can fall back to the snapshot. (Revision 2 used Supabase REST; revision 3 replaced it.)
- **Tailwind v3 via PostCSS** (`app/globals.css` holds the directives; `tailwind.config.js` content points at `app/` and `components/`). No separate CSS script, no committed stylesheet.
- **Vercel**, the existing host and the existing environment variables. No host migration, no new secrets.

Reason: every layer between the panel and the algorithm is a place they stop believing you. `lib/dsa/` is pure TypeScript — no React, no HTTP, no database client — taking arrays and objects and returning arrays and objects, so it can be read aloud and run in a REPL during the defense.

### Data model

```ts
// lib/dsa/types.ts
export type Item = {
  id: number;
  kind: "lost" | "found";
  title: string;
  description: string;
  category: string;      // umbrella | id | phone | bag | paper | other
  location: string;
  dateIso: string;       // reported date, drives browse order
  status: "open" | "returned";  // "claimed" removed in revision 3
  reporter: string;
  tags: string[];
  isSample: boolean;
  ownerToken: string;
  tokens: string[];      // derived at load; never a column, never on the wire
};
```

`tokens` is computed once when the corpus loads, so the database stores only what a human entered, and both search paths read the same array.

### Where the data lives

One table, unchanged from revision 1 — `supabase/schema.sql` is not edited, and is the one definition of the columns. The two lines that carry the security argument:

```sql
alter table items enable row level security;  -- and no policies: anon reads nothing
create index items_date_idx on items (date_iso desc);
```

**RLS is enabled with no policies, deliberately.** The anon key can do nothing at all; every read and write goes through the route handlers using the secret key, which lives only in Vercel's environment variables — never in `app/`, never in `components/`, never in the repo, never in chat. One secret, one place.

`owner_token` is minted by the browser on first use and stored in `localStorage`; it travels in an **`X-Owner-Token` header on every write** — one mechanism for `POST`, `PATCH` and `DELETE`, instead of a body field for one and a query parameter for another. The server allows a write only when it matches the row's token. Not security against a determined person — just enough that the public board is not wiped one careless click at a time.

### Structures

1. **Inverted index** — `Map<string, number[]>`, term to the ids of items containing it. Posting lists stay ascending, so intersecting two tokens is a merge walk and removing an item is a binary search plus a splice. This is the primary structure.
2. **Trie** — prefix tree over the vocabulary, each terminal node carrying a document frequency. Load-bearing for the matching rule: walking to the prefix node enumerates *exactly* the terms that start with it, which is how the indexed path implements the same rule as the scan instead of an approximation of it. Also ranks autocomplete by document frequency, which the map alone cannot do.
3. **AVL binary search tree keyed `(date_iso, id)`** — the data search tree. It owns browse order and date filters:
   - **In-order traversal, reversed** is browse order. The newest-first board is the tree's in-order sequence, not a sort applied to a list.
   - **Range query** (`2026-11-01` → `2026-11-22`) prunes whole subtrees: a node key below the low bound means its entire left subtree is out, above the high bound means its right subtree is out. That is the search algorithm, and `nodes_visited` is the count that shows the pruning working.
   - **Insert and delete rebalance**, reporting `rotations` and the resulting `height` to the panel.

**Why AVL and not a plain BST.** A plain BST is correct and smaller, but it is only fast when insertion order is kind. Measured on the committed fixture, inserting the 500 rows in the order the file lists them, a plain BST reaches height **27** where the ideal is 9; a date-ordered import — the natural shape of a CSV or a re-seed — puts every new key to the right of the last and collapses the tree to a list of 500, at which point browse is a linear scan wearing a tree costume. That is this document's own anti-goal. The AVL tree built from the same 500 inserts holds height **10** and performs **382 rotations** doing it, and those rotations are visible on screen. About 120 extra lines is the price of a tree that is actually doing the work.

### Matching rule (one rule, both paths)

Stated once, implemented twice, never restated in two dialects.

**Tokenize once.** `tokenize(text)` lowercases, splits on anything that is not a letter or digit (`/[\p{L}\p{N}]+/gu`, so "baño" survives), drops stopwords (English + Filipino particles) and tokens shorter than 2 characters, and returns unique tokens in first-seen order. Each item's tokens are computed once at load. Both paths read `item.tokens`; the scan never re-tokenizes, so editing the tokenizer cannot silently desynchronize them.

**Match rule.** A query is normalized by the same `tokenize`. An item matches iff, **for every query token**, at least one of its stored tokens **starts with** that query token. Multi-token queries are AND.

- Indexed: per query token, walk the trie to the prefix node, enumerate the terms beneath it (`payo` → `payong`, `payongan`), union their posting lists, then intersect the per-token sets.
- Linear: per item, test each stored token against each query token with the same `startsWith`; the item is examined whether or not it matches.

**Consequences, stated plainly.** Prefix, not substring: `payo` finds `payong`, but `yong` does not. Same rule for both paths — that is what makes the equality claim structural rather than coincidental. Substring or typo-tolerant matching would need n-gram or suffix structures, and is deliberately out of scope.

**Edge cases pinned down, because these are where the paths drift apart:**

- Repeated tokens inside an item — the stored list is unique, so a posting list holds an id once and the scan does not count the same token twice.
- Empty or all-stopword query — both return browse order, and the panel says *"no query tokens: showing browse, not search results"*, so no speed claim is made off an empty query.
- Fewer than 2 characters — the route rejects it before either path runs, with one message. Distinct from a 2+ character query that tokenizes to nothing but stopwords, which falls into the browse case.
- Case and punctuation — handled once, in the shared normalizer.
- Zero matches — both return zero; neither path gets a fallback the other lacks.

### Operations (the rubric's insert / delete / update / retrieve)

- **Insert**: tokenize, `POST` the row and take the returned id, binary-search-insert the id into each term's posting list, insert the terms into the trie, AVL-insert into the tree. Cost is `O(terms · log df + log n + rotations)`; the rotations are reported.
- **Update**: status-only changes are a single row update (cheap). Editing text fields is delete-then-insert in the index, which is the honest cost of a term index.
- **Delete**: for each of the item's terms, scan that posting list and remove the id — `O(sum of document frequencies)`, the visible price of fast lookup; decrement trie frequencies and prune empty branches; AVL-delete and rebalance, reporting `postings_scanned`, `rotations` and the new `height`.
- **Retrieve**: `search(query, filters)` plus recent-browse from the tree's in-order traversal.

### Query path

Both paths start from the same normalized query tokens and end at the same result-set contract; only the middle differs.

1. `tokenize(query)` — same function, same stopword list. No path-specific normalization.
2. **Indexed**: trie-walk each token to its prefix node, union the posting lists beneath it, intersect across tokens — the matching rule, executed through the index. That intersection is the candidate set.
3. **Linear**: the same `startsWith` test, item by item; every item is examined whether or not it matches.
4. Filters — category and status as predicates over the candidate set; date range via the BST range query plus membership. Applied identically after either path.
5. **Rank** by (matched query-token count desc, `dateIso` desc, `id` desc) with insertion sort, returning `comparisons` and `shifts`.
6. **Assert equality** — the id sets from both paths are compared before the response is built. A mismatch is returned and rendered, not swallowed: red banner, offending ids, the query that produced it.
7. Serialize.

The scan runs on every query even when the indexed path supplies the results. That costs a full scan per search and is worth it: it *is* the equality check, and it is why no result can be quietly wrong.

The engine is built **per request** from the rows the store returned. There is no module-level index, no lock, and no invalidation step, so the "stale index after a write" bug class does not exist. The trade is a few milliseconds of tokenizing per search, which the panel already reports as `build_ms` — the cost is on screen rather than assumed away.

### The comparison panel (the defense screen)

Both paths run server-side inside one request, so the panel reports both, no toggle. Two units, and only two, are compared across paths:

- **Items examined** — 500 for the scan (always all of them) against the intersection size for the index. Same noun, same meaning, machine-independent.
- **Median compute time over 20 runs**, measured *inside* the function with `performance.now()`, excluding the network. The response also reports round-trip time, labelled separately, so nobody conflates compute with Vercel latency.

The block below is the panel's shape, not a transcript. The item counts, terms, postings, trie nodes, height, rotations, node visits and diagnostics are properties of the committed fixture and are verified by `bun run check:snapshot`; only the millisecond figures and the time ratio move from run to run. (Each number must be internally consistent: a range that returns 87 rows cannot have visited 51 nodes, and a scan over 7,241 postings cannot stop at 3,481 prefix tests.)

```
indexed   items examined        2      compute 0.01 ms   (20 runs)
linear    items examined      500      compute 0.11 ms   (20 runs)
ratio                        250x                    ~15x
round trip (network, both)                    84 ms
same result set: 2 items OK  (ids 20, 21)

index: 445 terms · 7,241 postings · 1,598 trie nodes · build 13 ms for 500 rows
tree:  height 10 · rotations 382 · nodes visited 93   (range 2026-11-01 → 2026-11-22, 87 rows)
diagnostics, per path, NOT cross-comparable:
  indexed  trie nodes visited 14 · terms enumerated 2 · postings read 4
  linear   prefix tests 7,233
```

The same panel for `pa`, the worst-case chip: 25 terms beginning `pa` cover 275 of the 500 items, so the indexed path examines 275 and the ratio collapses toward 1×, with equality still OK. Two clicks move the demo from 250× to nearly 1× with nothing hidden in between.

Percentages come from items examined and compute time only. The per-path diagnostics are shown because a panel asks about them second, and they are labelled native to their own path: term lookups and prefix tests are not the same unit, and the panel does not pretend they are. The `tree:` line is a third unit again — nodes visited is a tree statistic, not a comparison.

Complexity, for the defense: the scan is `O(N · T)` over items × tokens. The index is `O(|q| + V_p + P)` — prefix walk, vocabulary terms under that prefix, postings read. The tree is `O(log n + k)` for a range query returning `k` rows, with height bounded by `1.44 log₂(n+2)` because it is balanced. And the bad case is stated, not hidden: a prefix matching most of the vocabulary produces posting lists close to the item set, so the indexed path approaches the scan, and the panel shows those numbers without embarrassment.

Search is debounced at 250 ms client-side, with a loading state, because it is a network request and pretending otherwise would be a lie the UI tells.

### Screens

```
┌ Lost & Found ── [source: supabase] [Clear sample rows] [+ Report] ─────┐
│ [ payo▾          ]  category ▾   status ▾   date ▾                     │
│ try: [payong] [payo] [pa ⚠ worst case] [carved handle] [cellphone]     │
│ ┌──────────────┬─────────────────────────┬──────────────────────────┐ │
│ │ suggestions  │ 2 results               │ ALGORITHMS               │ │
  │ │ payong    99 │ ▸ Black umbrella, …     │ items exam:  2  (0.01 ms)│ │
  │ │ paypay     8 │   open · bench 7 · 11-20│ items exam: 500 (0.11 ms)│ │
  │ │ payung     8 │ ▸ payong itim, carved…  │ ratio: 250x / ~15x       │ │
│ │              │   lost · gym · 11-18    │ OK same 2 results        │ │
│ │              │                         │ tree: h 10 · rot 382     │ │
│ └──────────────┴─────────────────────────┴──────────────────────────┘ │
└───────────────────────────────────────────────────────────────────────┘
```

Five one-click chips bracket the range — `payong` and `carved handle` (selective), `payo` (mid), `pa` (worst case, labelled), `cellphone` (near-duplicate cluster) — so a demo never has to type and can step from best case to worst case in two clicks.

- **Report form** (modal): kind, title, description, category, location, date, reporter, tags. Validates, then `POST /api/items`.
- **Item card**: status badge, "I think this is mine" (→ claimed), "Returned" (→ returned), delete. Those are the update and delete paths for the demo.
- **Source badge**: `supabase` or `snapshot — database unreachable`, describing **this response**. With degradation per request there is no sticky state to retry, so there is no retry button: searching again *is* the retry.
- **Algorithms panel**: the block above, plus the `tree:` line and a "clear sample rows" action that deletes `is_sample = true` in one call, so a real board starts empty without dropping the table.
- Result cards render at most 50 of the hits while the count stays exact — 275 cards is an interaction problem, not a data one.

### Offline fallback: the committed fixture

The failure this project refuses to accept: the room's wifi dies, or the free-tier project is asleep, and there is nothing to show. So the corpus exists twice, and the second copy is committed.

`data/snapshot.json` holds the same 500 rows, ids 1–500, roughly 240 KB, with a `count` and a `sha256` stamp. It is a **fixture now, not a generator's output**: revision 1 shipped a seeded Python generator and a drift check; both are deleted. Nothing regenerates these rows, so nothing needs to prove they still match a generator — but the numbers on the panel still have to describe the data on disk, so `scripts/check-snapshot.ts` verifies the declared count, unique and contiguous ids, required fields, and recomputes the digest over the canonical row serialization, failing on any difference. (If the deleted generator hashed a different serialization, the first run re-stamps the digest once and says so; after that it guards the file.) The script also prints the measured properties — 445 terms, 7,241 postings, mean 14.5 tokens per item, `pa` in 55% of items, `carved handle` on ids 20–21 — so the panel's claims are reproducible in one command.

**Two ways it is used, one code path:**

- **`STORE=snapshot next dev`** — the deliberate offline demo. Zero network calls. Writes go to an in-memory array and vanish on restart, which the badge says out loud.
- **Automatic degradation, per request** — `readBoard()` tries Supabase; if the read times out, resets, or answers 5xx, that same request is answered from the fixture, and the response says `source: "snapshot"`, `degraded: true`, with the reason. The badge therefore describes the answer in front of you rather than the state of a process.

**The trade, named.** Revision 1 made degradation sticky, with counters and a retry button. Sticky state needs a module-level variable that a serverless platform does not guarantee to keep or share, so it was a promise the platform could break silently. Per-response degradation has no state to get stuck and is more honest — it says where *this* answer came from. The cost: a flapping database can alternate sources between two searches, and the badge shows that per search instead of hiding it.

**Writes while degraded: refused, never faked.** Reads degrade; writes do not. Once the fallback is in play, `POST`/`PATCH`/`DELETE` return `503` with `{ "error": "not saved", "source": "snapshot" }`, nothing is queued, nothing lands in memory, nothing is retried. The write that tripped the failure may or may not have committed before the connection dropped, so the response says `outcome_unknown: true` and tells the user to check the board once the database answers — resending could duplicate a row that already exists. The deliberate offline demo is the different case: there is no database to be ambiguous about, so writes are accepted into memory, and the badge says they are lost on restart.

**Nothing algorithmic changes.** `lib/dsa/` receives an `Item[]` and does not know where it came from; `readBoard()` and `mutate()` hide which store answered.

`data/snapshot.json` is imported by the route bundle (`import snapshot from "@/data/snapshot.json"`), so it ships inside the function. No runtime filesystem read, which is what a read-only serverless filesystem requires.

**No external assets, and that is a requirement, not a preference.** No Google Fonts, no icon CDN, no script from a URL: system font stack, inline SVG, Tailwind's compiled CSS. An offline page that renders without its font is not offline.

### Deployment (Vercel)

| Setting | Value |
|---|---|
| Framework preset | Next.js (auto-detected from `package.json`) |
| Build command | `next build` (default) |
| Runtime | Node 24 (`engines`), same major as local |
| Environment variables | `DATABASE_URL`, `AUTH_SECRET`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` |
| `vercel.json` | not needed |
| `STORE` | **not set on Vercel** — the deployed app is always database-first, with the fixture as fallback |

One origin, one routing model: the page, its assets and the API all come from the same Next.js app, so what runs locally is what runs on Vercel.

**Two failure modes specific to this stack:**

- **Free-tier Supabase pauses a project after 7 days of inactivity.** The app no longer dies with it: the first read fails, the fixture answers that request, and the badge says so. Still worth opening the app a few times in the final month and confirming real rows the day before — a demo running on the fixture is a fallback, not the product.
- **Cold starts.** The first request to a sleeping function pays engine build plus a database read. Mitigation: the panel shows `build_ms`, and the demo starts with one throwaway query so the numbers the panel reads are warm.

**Deployed is not verified.** A successful deploy says the upload succeeded. It does not say the page renders, the assets carry the right content types, the function has its env vars, or search works on that origin. The deployed pass runs after every production deploy.

### Verification

- **Build pass**: `bun install && bun run build` (which runs `next build`) completes with no type errors.
- **Local pass**: `bun run dev` against the Supabase project; search returns both paths' numbers, ids match, insert / update / delete persist across a restart.
- **Offline pass** (the one that matters most): turn the wifi off entirely, run `STORE=snapshot bun run dev`, open the page, press all five chips, hit `/api/audit`, then insert, edit and delete a row. Everything must work with the radio off and the badge must read `snapshot`.
- **Parity pass**: the same five queries in snapshot mode and in database mode return identical ids and identical items-examined counts. Different numbers mean the fixture is stale.
- **Mid-demo failure drill**: with the app already running against Supabase, pause the project (or pull the network), then search — results still render from the fixture, the badge flips, and the panel describes the 500 fixture rows. A write must return 503 with the unknown-outcome message, not a fake success.
- **Equality audit**: `GET /api/audit` runs 50 queries (single token, multi-token, partial prefixes, all-stopword, zero-match, one-character) through both paths and reports mismatches. It must return 0 before the demo, since it is the check a panel will re-run by hand.
- **Worst-case pass**: `pa` shows indexed items examined in the hundreds and the ratio collapsing toward 1× while equality stays OK.
- **Tree pass**: the `tree:` line reads height 10 for 500 rows; a narrow date range reports `nodes_visited` well below 500, and a range covering everything reports 500 — the pruning is visible both ways.
- **Security pass**: with the anon key and no policies, a direct REST request to `items` is denied; the secret key appears in no file under `app/` or `components/` and in no client bundle; a `PATCH` without `X-Owner-Token` is refused.
- **Deployed pass**: after a production deploy, load the URL, add a record, reload, see it; confirm assets have correct content types and the console is clean; then open the URL on a phone and confirm the same record is there.
- No automated test suite: not requested, and the graded artifact is the running demo. The audit endpoint is a demo feature, not a suite.

## How this gets defended

- **"Why not just loop over the items?"** — the panel, on the projector, for a query matching 2 items out of 500: 2 items examined against 500, and the compute-time ratio beside it.
- **"How do you know the index is right?"** — the scan runs on every query and the result sets are compared before the response leaves; a disagreement is on screen in red, not in a comment.
- **"What does the index cost you?"** — delete a row and point at the posting-list scan; insert one and point at the tree's rotations and the build timer. Fast reads are paid for on writes.
- **"Isn't the trie just decoration?"** — type `pay` and show suggestions ordered by document frequency, which the map alone cannot produce.
- **"Isn't the tree just decoration?"** — the board's newest-first order *is* the tree's in-order traversal, so delete the tree and browse stops working; a date filter is a pruned range query, and `nodes_visited` shows it touching a fraction of 500 nodes. Then show the height staying at 10 while rows arrive in date order, where a plain BST would be a list.
- **"Isn't the DSA just JavaScript in the browser?"** — open the network tab: `/api/search` returns the numbers. The page has no index and no corpus; `lib/dsa/` is server-side TypeScript and the client bundle contains none of it.
- **"Is this a real system or a class demo?"** — open the deployed URL, post from a phone, show it on the laptop. Same table, same engine, same numbers.

## What's left to the builder

```
app/layout.tsx  page.tsx  globals.css
app/api/search/route.ts       GET  ?q=&category=&status=&from=&to=
app/api/suggest/route.ts      GET  ?prefix=&limit=
app/api/audit/route.ts        GET  equality audit, 50 queries
app/api/health/route.ts       GET  probes Supabase, reports the source
app/api/items/route.ts        POST create
app/api/items/[id]/route.ts   PATCH update, DELETE delete
app/api/samples/route.ts      DELETE clear is_sample rows
components/Board.tsx          client state: query, filters, payload, source badge
components/SearchBar.tsx      input, filters, the five chips
components/ResultsList.tsx    cards, status actions, delete
components/AlgorithmsPanel.tsx  both paths, ratios, index: and tree: lines, diagnostics
components/ReportDialog.tsx   the report form
components/StoreBadge.tsx     source + reason for this response
lib/dsa/types.ts              Item, Filters, PathMetrics, SearchResult
lib/dsa/tokenize.ts           the one tokenizer + stopwords
lib/dsa/inverted.ts           Map<string, number[]>, binary-search insert/remove
lib/dsa/trie.ts               prefix walk (explicit stack), document frequencies
lib/dsa/bst.ts                AVL keyed (date_iso, id): insert, delete, in-order, range, height, rotations
lib/dsa/rank.ts               insertion sort returning comparisons + shifts
lib/dsa/engine.ts             build, indexed path, linear path, equality assertion, audit
lib/store/types.ts            StoreError (carries an HTTP status), Board
lib/store/supabase.ts         PostgREST over fetch, 5 s timeout, error mapping
lib/store/snapshot.ts         the committed fixture, read-only or in-memory
lib/store/index.ts            readBoard() with per-request fallback, mutate()
lib/validate.ts               field rules shared by insert and update
scripts/seed.ts               push the fixture into Supabase as is_sample rows
scripts/check-snapshot.ts     count, ids, fields, digest, measured properties
data/snapshot.json            the 500 rows, committed, hash-checked
supabase/schema.sql           unchanged; run once, then seed, then setval the sequence
tailwind.config.js · postcss.config.js · package.json · tsconfig.json · next.config.ts
```

Open items, mine to settle unless the user prefers otherwise: the stopword list (short, English + Filipino particles — either way both paths get the same list); whether the alias map (`payong` ↔ `umbrella`) is worth its ten entries (only in shared query normalization if so); and whether `is_sample` rows are hidden from browse by default or shown with a badge.

Settled in this revision: Next.js + TypeScript on Vercel, no Python anywhere, one per-request engine, per-response degradation, the AVL tree over `(date_iso, id)`, the fixture as committed data, and the owner token in one header.
