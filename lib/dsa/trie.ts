/**
 * Prefix trie over the vocabulary, each terminal carrying a document frequency.
 *
 * Load-bearing for the matching rule: walking to the node for a prefix
 * enumerates *exactly* the terms that start with it, which is how the indexed
 * path answers the same question the linear scan answers with
 * `String.prototype.startsWith`.
 */

type TrieNode = {
  children: Map<string, TrieNode>;
  term: string | null;
  df: number;
};

function makeNode(): TrieNode {
  return { children: new Map(), term: null, df: 0 };
}

/** The terms under a prefix, plus how much of the trie was touched. */
export type PrefixWalk = {
  terms: string[];
  nodesVisited: number;
};

export class Trie {
  private root = makeNode();

  // -- writes -------------------------------------------------------------
  insert(term: string, df = 1): void {
    let node = this.root;
    for (const char of term) {
      let child = node.children.get(char);
      if (!child) {
        child = makeNode();
        node.children.set(char, child);
      }
      node = child;
    }
    if (node.term === null) {
      node.term = term;
      node.df = df;
    } else {
      node.df += df;
    }
  }

  /** Decrement the term's document frequency and prune dead branches. */
  remove(term: string): void {
    const path: [TrieNode, string][] = [];
    let node = this.root;
    for (const char of term) {
      const child = node.children.get(char);
      if (!child) return;
      path.push([node, char]);
      node = child;
    }
    if (node.term === null) return;
    node.df -= 1;
    if (node.df > 0) return;
    node.term = null;
    for (let index = path.length - 1; index >= 0; index -= 1) {
      const [parent, char] = path[index];
      const child = parent.children.get(char);
      if (!child) break;
      if (child.term === null && child.children.size === 0) parent.children.delete(char);
      else break;
    }
  }

  // -- reads --------------------------------------------------------------
  /** Every term starting with `prefix`, and the nodes visited to get there. */
  walk(prefix: string): PrefixWalk {
    let node = this.root;
    let visited = 0;
    for (const char of prefix) {
      const child = node.children.get(char);
      visited += 1;
      if (!child) return { terms: [], nodesVisited: visited };
      node = child;
    }

    const terms: string[] = [];
    const stack: TrieNode[] = [node];
    while (stack.length) {
      const current = stack.pop() as TrieNode;
      visited += 1;
      if (current.term !== null) terms.push(current.term);
      const keys = [...current.children.keys()].sort().reverse();
      for (const char of keys) stack.push(current.children.get(char) as TrieNode);
    }
    return { terms, nodesVisited: visited };
  }

  /** Autocomplete: terms under `prefix`, most-used first. */
  complete(prefix: string, limit = 8): PrefixWalk {
    const found = this.walk(prefix);
    if (!found.terms.length) return found;
    const ordered = [...found.terms].sort((left, right) => {
      const diff = this.df(right) - this.df(left);
      if (diff !== 0) return diff;
      return left < right ? -1 : left > right ? 1 : 0;
    });
    return { terms: ordered.slice(0, limit), nodesVisited: found.nodesVisited };
  }

  df(term: string): number {
    let node: TrieNode | undefined = this.root;
    for (const char of term) {
      node = node.children.get(char);
      if (!node) return 0;
    }
    return node.df;
  }

  get nodeCount(): number {
    let total = 0;
    const stack: TrieNode[] = [this.root];
    while (stack.length) {
      const node = stack.pop() as TrieNode;
      total += 1;
      for (const child of node.children.values()) stack.push(child);
    }
    return total;
  }
}
