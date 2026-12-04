/**
 * AVL binary search tree keyed (date_iso, id) — the data search tree.
 *
 * It owns browse order and date filters:
 *   - in-order traversal, reversed, *is* browse order;
 *   - a date range is a pruned range query, and `nodesVisited` is the count
 *     that shows the pruning working;
 *   - insert and delete rebalance, reporting rotations and the resulting
 *     height.
 *
 * A plain BST would degenerate to a list under a date-ordered import; the
 * height staying logarithmic is the whole point of the balance factor.
 */

type Node = {
  dateIso: string;
  id: number;
  left: Node | null;
  right: Node | null;
  height: number;
};

function height(node: Node | null): number {
  return node ? node.height : 0;
}

function refresh(node: Node): void {
  node.height = 1 + Math.max(height(node.left), height(node.right));
}

function balanceFactor(node: Node): number {
  return height(node.left) - height(node.right);
}

/** Compare keys: date first, then id. */
function compare(dateA: string, idA: number, dateB: string, idB: number): number {
  if (dateA < dateB) return -1;
  if (dateA > dateB) return 1;
  return idA - idB;
}

export class AvlByDate {
  private root: Node | null = null;
  private count = 0;
  /** Total rotations performed since the tree was built. */
  rotations = 0;

  get height(): number {
    return height(this.root);
  }

  get size(): number {
    return this.count;
  }

  // -- writes -------------------------------------------------------------
  insert(id: number, dateIso: string): void {
    this.root = this.insertNode(this.root, dateIso, id);
    this.count += 1;
  }

  /** Returns the rotations this delete cost and the resulting height. */
  remove(id: number, dateIso: string): { rotations: number; height: number } {
    if (!this.find(this.root, dateIso, id)) return { rotations: 0, height: this.height };
    const before = this.rotations;
    this.root = this.removeNode(this.root, dateIso, id);
    this.count -= 1;
    return { rotations: this.rotations - before, height: this.height };
  }

  private insertNode(node: Node | null, dateIso: string, id: number): Node {
    if (!node) return { dateIso, id, left: null, right: null, height: 1 };
    const order = compare(dateIso, id, node.dateIso, node.id);
    if (order === 0) return node;
    if (order < 0) node.left = this.insertNode(node.left, dateIso, id);
    else node.right = this.insertNode(node.right, dateIso, id);
    refresh(node);
    return this.rebalance(node);
  }

  private removeNode(node: Node | null, dateIso: string, id: number): Node | null {
    if (!node) return null;
    const order = compare(dateIso, id, node.dateIso, node.id);
    if (order < 0) {
      node.left = this.removeNode(node.left, dateIso, id);
    } else if (order > 0) {
      node.right = this.removeNode(node.right, dateIso, id);
    } else if (!node.left) {
      return node.right;
    } else if (!node.right) {
      return node.left;
    } else {
      const successor = this.leftmost(node.right);
      node.dateIso = successor.dateIso;
      node.id = successor.id;
      node.right = this.removeNode(node.right, successor.dateIso, successor.id);
    }
    refresh(node);
    return this.rebalance(node);
  }

  private leftmost(node: Node): Node {
    let current = node;
    while (current.left) current = current.left;
    return current;
  }

  private find(node: Node | null, dateIso: string, id: number): Node | null {
    let current = node;
    while (current) {
      const order = compare(dateIso, id, current.dateIso, current.id);
      if (order === 0) return current;
      current = order < 0 ? current.left : current.right;
    }
    return null;
  }

  private rebalance(node: Node): Node {
    const balance = balanceFactor(node);
    if (balance > 1) {
      if (balanceFactor(node.left as Node) < 0) {
        node.left = this.rotateLeft(node.left as Node);
      }
      return this.rotateRight(node);
    }
    if (balance < -1) {
      if (balanceFactor(node.right as Node) > 0) {
        node.right = this.rotateRight(node.right as Node);
      }
      return this.rotateLeft(node);
    }
    return node;
  }

  private rotateRight(node: Node): Node {
    const pivot = node.left as Node;
    node.left = pivot.right;
    pivot.right = node;
    refresh(node);
    refresh(pivot);
    this.rotations += 1;
    return pivot;
  }

  private rotateLeft(node: Node): Node {
    const pivot = node.right as Node;
    node.right = pivot.left;
    pivot.left = node;
    refresh(node);
    refresh(pivot);
    this.rotations += 1;
    return pivot;
  }

  // -- reads --------------------------------------------------------------
  /** Browse order: the in-order sequence, reversed. */
  newestFirst(): number[] {
    const ids: number[] = [];
    const stack: Node[] = [];
    let node: Node | null = this.root;
    while (node || stack.length) {
      while (node) {
        stack.push(node);
        node = node.right;
      }
      node = stack.pop() as Node;
      ids.push(node.id);
      node = node.left;
    }
    return ids;
  }

  /** Browse order: the in-order sequence, oldest first. */
  oldestFirst(): number[] {
    const ids: number[] = [];
    const stack: Node[] = [];
    let node: Node | null = this.root;
    while (node || stack.length) {
      while (node) {
        stack.push(node);
        node = node.left;
      }
      node = stack.pop() as Node;
      ids.push(node.id);
      node = node.right;
    }
    return ids;
  }

  /**
   * Ids whose date falls in [from, to]; either bound may be missing.
   *
   * A node below the low bound takes its whole left subtree out, a node above
   * the high bound takes its right subtree out — that pruning is what
   * `nodesVisited` measures against a full 500-node walk.
   */
  between(from: string | null, to: string | null): { ids: number[]; nodesVisited: number } {
    const ids: number[] = [];
    let nodesVisited = 0;

    const walk = (node: Node | null): void => {
      if (!node) return;
      nodesVisited += 1;
      if (from !== null && node.dateIso < from) {
        walk(node.right);
        return;
      }
      if (to !== null && node.dateIso > to) {
        walk(node.left);
        return;
      }
      walk(node.left);
      ids.push(node.id);
      walk(node.right);
    };

    walk(this.root);
    return { ids, nodesVisited };
  }
}
