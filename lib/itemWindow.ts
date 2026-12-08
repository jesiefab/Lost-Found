/**
 * Requests to open a report's card window (the board's ItemModal) from outside
 * the board, such as a notification row. The board is the only place holding a
 * modal, so the request is kept until the board subscribes to it — that way a
 * click from another page can navigate to the board and still open the card.
 */
let pending: number | null = null;
const listeners = new Set<(itemId: number) => void>();

export function openItemWindow(itemId: number): void {
  if (listeners.size > 0) {
    for (const listener of listeners) listener(itemId);
    pending = null;
    return;
  }
  pending = itemId;
}

export function subscribeItemWindow(listener: (itemId: number) => void): () => void {
  listeners.add(listener);
  if (pending !== null) {
    const itemId = pending;
    pending = null;
    listener(itemId);
  }
  return () => {
    listeners.delete(listener);
  };
}
