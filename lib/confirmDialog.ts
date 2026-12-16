/**
 * One shared verification window for destructive actions (deleting a report,
 * a comment, sample rows, and so on). Any part of the UI calls askConfirm()
 * and awaits a boolean; ConfirmDialogHost draws the window once for the whole
 * app, so the browser's own alert/confirm box is never used.
 */
export type ConfirmOptions = {
  title: string;
  message?: string;
  /** Extra context shown in a small box, such as the report name. */
  detail?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: "danger" | "default";
};

export type ConfirmRequest = ConfirmOptions & { id: number };

let pending: ConfirmRequest | null = null;
let nextId = 1;
const resolvers = new Map<number, (confirmed: boolean) => void>();
const listeners = new Set<(request: ConfirmRequest | null) => void>();

function publish() {
  for (const listener of listeners) listener(pending);
}

function cancelPending() {
  if (!pending) return;
  const id = pending.id;
  pending = null;
  const resolve = resolvers.get(id);
  resolvers.delete(id);
  resolve?.(false);
  publish();
}

export function getConfirmRequest(): ConfirmRequest | null {
  return pending;
}

/** Opens the verification window and resolves true only when the user confirms. */
export function askConfirm(options: ConfirmOptions): Promise<boolean> {
  if (typeof window === "undefined") return Promise.resolve(false);
  cancelPending();
  const request: ConfirmRequest = { ...options, id: nextId++ };
  pending = request;
  publish();
  return new Promise<boolean>((resolve) => {
    resolvers.set(request.id, resolve);
  });
}

/** Answers the verification window from the UI. */
export function resolveConfirm(id: number, confirmed: boolean): void {
  const resolve = resolvers.get(id);
  resolvers.delete(id);
  if (pending?.id === id) {
    pending = null;
    publish();
  }
  resolve?.(confirmed);
}

export function subscribeConfirmDialog(
  listener: (request: ConfirmRequest | null) => void,
): () => void {
  listeners.add(listener);
  listener(pending);
  return () => {
    listeners.delete(listener);
  };
}
