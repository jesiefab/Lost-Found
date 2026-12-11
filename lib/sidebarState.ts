/**
 * The sidebar collapse state, shared by the shell that owns it and the board.
 * A collapsed rail gives the board more width, so the grid shows one more
 * column. The value is client only; the board starts with the expanded layout.
 */
let collapsed = false;
const listeners = new Set<(collapsed: boolean) => void>();

export function getSidebarCollapsed(): boolean {
  return collapsed;
}

export function setSidebarCollapsed(next: boolean): void {
  if (next === collapsed) return;
  collapsed = next;
  for (const listener of listeners) listener(next);
}

export function subscribeSidebarCollapsed(listener: (collapsed: boolean) => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
