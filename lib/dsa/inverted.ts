/**
 * Inverted index: term -> ascending posting list of item ids.
 *
 * Posting lists are kept sorted so intersecting two tokens is a merge walk and
 * removing an item is a binary search plus a splice — no rebuilding, no
 * tombstones.
 */

function lowerBound(list: number[], value: number): number {
  let low = 0;
  let high = list.length;
  while (low < high) {
    const mid = (low + high) >>> 1;
    if (list[mid] < value) low = mid + 1;
    else high = mid;
  }
  return low;
}

export class InvertedIndex {
  private postings = new Map<string, number[]>();

  // -- writes -------------------------------------------------------------
  add(itemId: number, tokens: string[]): void {
    for (const term of tokens) {
      let list = this.postings.get(term);
      if (!list) {
        list = [];
        this.postings.set(term, list);
      }
      const at = lowerBound(list, itemId);
      if (at === list.length || list[at] !== itemId) list.splice(at, 0, itemId);
    }
  }

  /**
   * Drop the id from every term it carried.
   *
   * Returns the number of postings entries scanned (sum of the touched
   * document frequencies) — the visible price of a delete, reported by the
   * panel rather than left as a claim.
   */
  remove(itemId: number, tokens: string[]): number {
    let scanned = 0;
    for (const term of tokens) {
      const list = this.postings.get(term);
      if (!list || list.length === 0) continue;
      scanned += list.length;
      const at = lowerBound(list, itemId);
      if (at < list.length && list[at] === itemId) list.splice(at, 1);
      if (list.length === 0) this.postings.delete(term);
    }
    return scanned;
  }

  // -- reads --------------------------------------------------------------
  postingsFor(term: string): number[] {
    return this.postings.get(term) ?? [];
  }

  terms(): string[] {
    return [...this.postings.keys()];
  }

  documentFrequency(term: string): number {
    return this.postings.get(term)?.length ?? 0;
  }

  has(term: string): boolean {
    return this.postings.has(term);
  }

  get termCount(): number {
    return this.postings.size;
  }

  get postingCount(): number {
    let total = 0;
    for (const list of this.postings.values()) total += list.length;
    return total;
  }
}
