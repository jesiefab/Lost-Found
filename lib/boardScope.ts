/**
 * The board's "whose reports" scope, shared by the sidebar entries and the
 * board itself. My Finds / My Losts filter the board in place instead of
 * navigating to a separate page, so both components read the same value.
 */
export type BoardScope = { mine: boolean; kind: "" | "found" | "lost" };

const DEFAULT_SCOPE: BoardScope = { mine: false, kind: "" };

let current: BoardScope = DEFAULT_SCOPE;
const listeners = new Set<(scope: BoardScope) => void>();

export function getBoardScope(): BoardScope {
  return current;
}

export function setBoardScope(next: BoardScope): void {
  current = next;
  for (const listener of listeners) listener(next);
}

/** Pressing the active entry again clears the scope. */
export function toggleBoardScope(kind: "found" | "lost"): BoardScope {
  const next: BoardScope =
    current.mine && current.kind === kind ? DEFAULT_SCOPE : { mine: true, kind };
  setBoardScope(next);
  return next;
}

export function subscribeBoardScope(listener: (scope: BoardScope) => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
