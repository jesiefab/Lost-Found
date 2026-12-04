/**
 * Insertion-sort ranking: most matched query tokens first, then newest.
 *
 * Insertion sort on purpose — the result list is short (it is the candidate set
 * the index narrowed to), and a hand-written sort is something to defend. The
 * comparison and shift counts are returned so the panel can show the cost.
 */

import type { Item, SortStats } from "./types";

/** 1 if `left` sorts before `right`, -1 after, 0 tied on every key. */
function outranks(left: Item, right: Item, counts: Map<number, number>, newestFirst: boolean): number {
  const leftHits = counts.get(left.id) ?? 0;
  const rightHits = counts.get(right.id) ?? 0;
  if (leftHits !== rightHits) return leftHits > rightHits ? 1 : -1;
  if (left.dateIso !== right.dateIso) {
    if (newestFirst) return left.dateIso > right.dateIso ? 1 : -1;
    return left.dateIso < right.dateIso ? 1 : -1;
  }
  if (left.id !== right.id) {
    if (newestFirst) return left.id > right.id ? 1 : -1;
    return left.id < right.id ? 1 : -1;
  }
  return 0;
}

export function sortRanked(
  items: Item[],
  counts: Map<number, number>,
  newestFirst = true,
): { ordered: Item[]; stats: SortStats } {
  const ordered = [...items];
  let comparisons = 0;
  let shifts = 0;
  for (let index = 1; index < ordered.length; index += 1) {
    const current = ordered[index];
    let cursor = index - 1;
    while (cursor >= 0) {
      comparisons += 1;
      if (outranks(current, ordered[cursor], counts, newestFirst) > 0) {
        ordered[cursor + 1] = ordered[cursor];
        shifts += 1;
        cursor -= 1;
      } else {
        break;
      }
    }
    ordered[cursor + 1] = current;
  }
  return { ordered, stats: { comparisons, shifts } };
}
