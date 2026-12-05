/**
 * The query path: one matching rule, two implementations, both measured.
 *
 * The scan runs on every query even when the index has the answer. That costs a
 * full pass per search and buys the thing this project is actually about: the
 * result sets are compared before the response leaves, and a disagreement is
 * returned and rendered rather than swallowed.
 *
 * The engine is built per request from the rows the store returned. There is no
 * module-level index and no invalidation step, so the "stale index after a
 * write" bug class does not exist.
 */

import { AvlByDate } from "./bst";
import { InvertedIndex } from "./inverted";
import { sortRanked } from "./rank";
import { tokenize } from "./tokenize";
import { Trie } from "./trie";
import {
  searchableText,
  toPublic,
  withTokens,
  type AuditPayload,
  type Filters,
  type IndexStats,
  type Item,
  type PathMetrics,
  type PathPayload,
  type SearchPayload,
  type SearchResult,
  type Suggestion,
  type TreeStats,
} from "./types";

export const TIMING_RUNS = 20;

function round4(value: number): number {
  return Math.round(value * 10000) / 10000;
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

function median(values: number[]): number {
  const sorted = [...values].sort((left, right) => left - right);
  const middle = sorted.length >> 1;
  if (sorted.length % 2 === 1) return sorted[middle];
  return (sorted[middle - 1] + sorted[middle]) / 2;
}

function sameSet(left: Set<number>, right: Set<number>): boolean {
  if (left.size !== right.size) return false;
  for (const value of left) if (!right.has(value)) return false;
  return true;
}

function intersect(left: Set<number>, right: Set<number>): Set<number> {
  const result = new Set<number>();
  for (const value of left) if (right.has(value)) result.add(value);
  return result;
}

type PathRun = () => { ids: Set<number>; diagnostics: Record<string, number> };

export class SearchEngine {
  private items = new Map<number, Item>();
  private index = new InvertedIndex();
  private trie = new Trie();
  private tree = new AvlByDate();
  readonly buildMs: number;

  constructor(items: Iterable<Item> = []) {
    const started = performance.now();
    for (const item of items) this.add(item);
    this.buildMs = performance.now() - started;
  }

  // -- writes: the rubric's insert / update / delete ----------------------
  add(item: Item): Item {
    const tokenized = withTokens(item, tokenize(searchableText(item)));
    this.items.set(tokenized.id, tokenized);
    this.index.add(tokenized.id, tokenized.tokens);
    for (const term of tokenized.tokens) this.trie.insert(term);
    this.tree.insert(tokenized.id, tokenized.dateIso);
    return tokenized;
  }

  remove(itemId: number): { postings_scanned: number; rotations: number; height: number } {
    const item = this.items.get(itemId);
    if (!item) throw new Error(`item ${itemId} is not in the corpus`);
    this.items.delete(itemId);
    const postingsScanned = this.index.remove(itemId, item.tokens);
    for (const term of item.tokens) this.trie.remove(term);
    const { rotations, height } = this.tree.remove(itemId, item.dateIso);
    return { postings_scanned: postingsScanned, rotations, height };
  }

  /** An edit is delete-then-insert in the index: the honest cost. */
  replace(item: Item): Item {
    if (this.items.has(item.id)) this.remove(item.id);
    return this.add(item);
  }

  get(itemId: number): Item | undefined {
    return this.items.get(itemId);
  }

  // -- reads --------------------------------------------------------------
  get size(): number {
    return this.items.size;
  }

  allItems(): Item[] {
    return [...this.items.values()];
  }

  newest(limit?: number): Item[] {
    const ids = this.tree.newestFirst();
    const wanted = limit === undefined ? ids : ids.slice(0, limit);
    return wanted
      .filter((itemId) => this.items.has(itemId))
      .map((itemId) => this.items.get(itemId) as Item);
  }

  get indexStats(): IndexStats {
    return {
      documents: this.items.size,
      terms: this.index.termCount,
      postings: this.index.postingCount,
      trie_nodes: this.trie.nodeCount,
      build_ms: round4(this.buildMs),
    };
  }

  suggestions(prefix: string, limit = 8): Suggestion[] {
    const walk = this.trie.complete(prefix.toLowerCase(), limit);
    return walk.terms.map((term) => ({ term, df: this.index.documentFrequency(term) }));
  }

  // -- the two paths ------------------------------------------------------
  private indexedIds(queryTokens: string[]): {
    ids: Set<number>;
    diagnostics: Record<string, number>;
  } {
    const diagnostics = { trie_nodes_visited: 0, terms_enumerated: 0, postings_read: 0 };
    const perToken: Set<number>[] = [];
    for (const token of queryTokens) {
      const walk = this.trie.walk(token);
      diagnostics.trie_nodes_visited += walk.nodesVisited;
      diagnostics.terms_enumerated += walk.terms.length;
      const candidates = new Set<number>();
      for (const term of walk.terms) {
        const postings = this.index.postingsFor(term);
        diagnostics.postings_read += postings.length;
        for (const id of postings) candidates.add(id);
      }
      perToken.push(candidates);
    }
    if (!perToken.length) return { ids: new Set(), diagnostics };
    const result = new Set(perToken[0]);
    for (let position = 1; position < perToken.length; position += 1) {
      for (const id of result) if (!perToken[position].has(id)) result.delete(id);
    }
    return { ids: result, diagnostics };
  }

  private linearIds(queryTokens: string[]): {
    ids: Set<number>;
    diagnostics: Record<string, number>;
  } {
    const diagnostics = { prefix_tests: 0, items_short_circuited: 0 };
    const matched = new Set<number>();
    for (const [itemId, item] of this.items) {
      let itemMatches = true;
      for (const token of queryTokens) {
        let hit = false;
        for (const candidate of item.tokens) {
          diagnostics.prefix_tests += 1;
          if (candidate.startsWith(token)) {
            hit = true;
            break;
          }
        }
        if (!hit) {
          itemMatches = false;
          diagnostics.items_short_circuited += 1;
          break;
        }
      }
      if (itemMatches) matched.add(itemId);
    }
    return { ids: matched, diagnostics };
  }

  private measure(run: PathRun, runs: number): {
    ids: Set<number>;
    ms: number;
    diagnostics: Record<string, number>;
  } {
    run(); // warm-up, untimed
    const durations: number[] = [];
    let last = run();
    for (let attempt = 0; attempt < Math.max(1, runs); attempt += 1) {
      const started = performance.now();
      last = run();
      durations.push(performance.now() - started);
    }
    return { ids: last.ids, ms: median(durations), diagnostics: last.diagnostics };
  }

  private allowedIds(filters: Filters): { ids: Set<number> | null; nodesVisited: number | null } {
    let allowed: Set<number> | null = null;
    let nodesVisited: number | null = null;
    if (filters.dateFrom || filters.dateTo) {
      const range = this.tree.between(filters.dateFrom ?? null, filters.dateTo ?? null);
      allowed = new Set(range.ids);
      nodesVisited = range.nodesVisited;
    }
    if (filters.kind) {
      const wanted = filters.kind.trim().toLowerCase();
      const subset = new Set<number>();
      for (const [itemId, item] of this.items) {
        if (item.kind.toLowerCase() === wanted) subset.add(itemId);
      }
      allowed = allowed === null ? subset : intersect(allowed, subset);
    }
    if (filters.category) {
      const wanted = filters.category.trim().toLowerCase();
      const subset = new Set<number>();
      for (const [itemId, item] of this.items) {
        if (item.category.toLowerCase() === wanted) subset.add(itemId);
      }
      allowed = allowed === null ? subset : intersect(allowed, subset);
    }
    if (filters.status) {
      const wanted = filters.status.trim().toLowerCase();
      const subset = new Set<number>();
      for (const [itemId, item] of this.items) {
        if (item.status.toLowerCase() === wanted) subset.add(itemId);
      }
      allowed = allowed === null ? subset : intersect(allowed, subset);
    }
    return { ids: allowed, nodesVisited };
  }

  private static matchedCounts(items: Item[], queryTokens: string[]): Map<number, number> {
    const counts = new Map<number, number>();
    for (const item of items) {
      let hits = 0;
      for (const token of queryTokens) {
        if (item.tokens.some((candidate) => candidate.startsWith(token))) hits += 1;
      }
      counts.set(item.id, hits);
    }
    return counts;
  }

  private treeStats(nodesVisited: number | null, filters: Filters): TreeStats {
    return {
      height: this.tree.height,
      rotations: this.tree.rotations,
      nodes_visited: nodesVisited,
      from: filters.dateFrom ?? null,
      to: filters.dateTo ?? null,
    };
  }

  private browse(filters: Filters): SearchResult {
    const allowed = this.allowedIds(filters);
    const allowedIds = allowed.ids;
    const traversal = filters.sort === "oldest" ? this.tree.oldestFirst() : this.tree.newestFirst();
    const ids = traversal
      .filter((itemId) => allowedIds === null || allowedIds.has(itemId));
    const items = ids
      .filter((itemId) => this.items.has(itemId))
      .map((itemId) => this.items.get(itemId) as Item);
    return {
      query: "",
      tokens: [],
      mode: "browse",
      ids,
      items,
      indexed: null,
      linear: null,
      equal: null,
      onlyIndexed: [],
      onlyLinear: [],
      corpusSize: this.items.size,
      indexStats: this.indexStats,
      sort: null,
      note: "no query tokens: showing browse order, not search results",
      tree: this.treeStats(allowed.nodesVisited, filters),
    };
  }

  search(query: string, filters: Filters = {}, timingRuns: number = TIMING_RUNS): SearchResult {
    const queryTokens = tokenize(query);
    if (!queryTokens.length) return query.trim() ? this.noSearchTerms(timingRuns) : this.browse(filters);

    const indexed = this.measure(() => this.indexedIds(queryTokens), timingRuns);
    const linear = this.measure(() => this.linearIds(queryTokens), timingRuns);

    const allowed = this.allowedIds(filters);
    const finalIndexed = allowed.ids ? intersect(indexed.ids, allowed.ids) : indexed.ids;
    const finalLinear = allowed.ids ? intersect(linear.ids, allowed.ids) : linear.ids;
    const equal = sameSet(finalIndexed, finalLinear);
    const onlyIndexed = [...finalIndexed].filter((id) => !finalLinear.has(id)).sort((a, b) => a - b);
    const onlyLinear = [...finalLinear].filter((id) => !finalIndexed.has(id)).sort((a, b) => a - b);

    const candidates = [...finalIndexed]
      .filter((itemId) => this.items.has(itemId))
      .map((itemId) => this.items.get(itemId) as Item);
    const counts = SearchEngine.matchedCounts(candidates, queryTokens);
    const newestFirst = filters.sort !== "oldest";
    const { ordered, stats } = sortRanked(candidates, counts, newestFirst);

    const indexedMetrics: PathMetrics = {
      itemsExamined: indexed.ids.size,
      computeMs: indexed.ms,
      diagnostics: indexed.diagnostics,
    };
    const linearMetrics: PathMetrics = {
      itemsExamined: this.items.size,
      computeMs: linear.ms,
      diagnostics: linear.diagnostics,
    };

    return {
      query,
      tokens: queryTokens,
      mode: "search",
      ids: ordered.map((item) => item.id),
      items: ordered,
      indexed: indexedMetrics,
      linear: linearMetrics,
      equal,
      onlyIndexed,
      onlyLinear,
      corpusSize: this.items.size,
      indexStats: this.indexStats,
      sort: stats,
      note: "",
      tree: this.treeStats(allowed.nodesVisited, filters),
    };
  }

  /**
   * A non-empty query made only of ignored words searches for nothing. Returning
   * an empty set keeps it honest; browsing here would answer a query the user
   * never asked. Both paths still report, so the mandated comparison holds.
   */
  private noSearchTerms(timingRuns: number): SearchResult {
    const indexed = this.measure(
      () => ({
        ids: new Set<number>(),
        diagnostics: { trie_nodes_visited: 0, terms_enumerated: 0, postings_read: 0 },
      }),
      timingRuns,
    );
    const linear = this.measure(
      () => ({
        ids: new Set<number>(),
        diagnostics: { prefix_tests: 0, items_short_circuited: 0 },
      }),
      timingRuns,
    );
    const indexedMetrics: PathMetrics = {
      itemsExamined: 0,
      computeMs: indexed.ms,
      diagnostics: indexed.diagnostics,
    };
    const linearMetrics: PathMetrics = {
      itemsExamined: this.items.size,
      computeMs: linear.ms,
      diagnostics: linear.diagnostics,
    };
    return {
      query: "",
      tokens: [],
      mode: "search",
      ids: [],
      items: [],
      indexed: indexedMetrics,
      linear: linearMetrics,
      equal: true,
      onlyIndexed: [],
      onlyLinear: [],
      corpusSize: this.items.size,
      indexStats: this.indexStats,
      sort: { comparisons: 0, shifts: 0 },
      note: "every word in that query was ignored as a common word — nothing was searched",
      tree: this.treeStats(null, {}),
    };
  }

  // -- the audit the panel can re-run by hand -----------------------------
  auditQueries(limit = 50): string[] {
    const terms = this.index.terms().sort((left, right) => {
      const difference = this.index.documentFrequency(right) - this.index.documentFrequency(left);
      if (difference !== 0) return difference;
      return left < right ? -1 : left > right ? 1 : 0;
    });
    const queries: string[] = [];
    const add = (value: string): void => {
      const trimmed = value.trim();
      if (trimmed && !queries.includes(trimmed)) queries.push(trimmed);
    };

    for (const term of terms.slice(0, 14)) add(term);
    for (const term of terms.slice(0, 5)) {
      for (const size of [2, 3, 4]) add(term.slice(0, size));
    }
    for (let index = 0; index < Math.min(8, terms.length - 1); index += 2) {
      add(`${terms[index]} ${terms[index + 1]}`);
    }
    if (this.index.has("carved")) add("carved handle");
    for (const term of terms.slice(-4)) add(term);
    add("zzzznotathing"); // zero matches on both paths
    for (const item of this.newest(5)) add(item.title);
    for (const term of terms.slice(14)) {
      if (queries.length >= limit + 10) break;
      add(term);
    }

    // Only queries that produce tokens go through both paths; the two browse
    // cases are appended after the comparable ones so the audit really
    // compares `limit` queries rather than 50 minus its own edges.
    const comparable = queries.filter((query) => tokenize(query).length > 0);
    return [...comparable.slice(0, limit), "sa ng mga", "p"];
  }

  audit(limit = 50): AuditPayload {
    const queries = this.auditQueries(limit);
    const mismatches: AuditPayload["mismatches"] = [];
    let compared = 0;
    for (const query of queries) {
      // The audit compares id sets; the timing runs a search needs for its
      // panel buy it nothing and cost extra path executions per query.
      const result = this.search(query, {}, 1);
      if (result.mode !== "search" || result.equal === null) continue;
      compared += 1;
      if (!result.equal) {
        mismatches.push({
          query,
          tokens: result.tokens,
          only_indexed: result.onlyIndexed,
          only_linear: result.onlyLinear,
        });
      }
    }
    return {
      ok: mismatches.length === 0,
      queries: queries.length,
      compared,
      mismatches,
      corpus_size: this.items.size,
      index_stats: this.indexStats,
    };
  }
}

function pathPayload(metrics: PathMetrics | null): PathPayload | null {
  if (!metrics) return null;
  return {
    items_examined: metrics.itemsExamined,
    compute_ms: round4(metrics.computeMs),
    diagnostics: { ...metrics.diagnostics },
  };
}

export function toPayload(result: SearchResult): SearchPayload {
  const ratioItems =
    result.indexed && result.linear && result.indexed.itemsExamined > 0
      ? round2(result.linear.itemsExamined / result.indexed.itemsExamined)
      : null;
  const ratioTime =
    result.indexed && result.linear && result.indexed.computeMs > 0
      ? round2(result.linear.computeMs / result.indexed.computeMs)
      : null;
  return {
    query: result.query,
    tokens: result.tokens,
    mode: result.mode,
    note: result.note,
    corpus_size: result.corpusSize,
    count: result.ids.length,
    ids: result.ids,
    items: result.items.map(toPublic),
    indexed: pathPayload(result.indexed),
    linear: pathPayload(result.linear),
    ratio: { items: ratioItems, time: ratioTime },
    equal: result.equal,
    mismatch: { only_indexed: result.onlyIndexed, only_linear: result.onlyLinear },
    index_stats: result.indexStats,
    sort: result.sort,
    tree: result.tree,
  };
}
