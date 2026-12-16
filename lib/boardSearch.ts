export type BoardSearch = {
  query: string;
  kind: string;
  category: string;
  status: string;
  from: string;
  sort: string;
};

export const DEFAULT_BOARD_SEARCH: BoardSearch = {
  query: "",
  kind: "",
  category: "",
  status: "",
  from: "",
  sort: "newest",
};

let current: BoardSearch = { ...DEFAULT_BOARD_SEARCH };
const listeners = new Set<(value: BoardSearch) => void>();

export function getBoardSearch(): BoardSearch {
  return current;
}

export function setBoardSearch(patch: Partial<BoardSearch>): void {
  const next = { ...current, ...patch };
  if (
    next.query === current.query &&
    next.kind === current.kind &&
    next.category === current.category &&
    next.status === current.status &&
    next.from === current.from &&
    next.sort === current.sort
  ) {
    return;
  }
  current = next;
  for (const listener of listeners) listener(current);
}

export function subscribeBoardSearch(listener: (value: BoardSearch) => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
