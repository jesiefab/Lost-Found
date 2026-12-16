export type HomeView = "landing" | "browse";

let current: HomeView = "landing";
const listeners = new Set<(view: HomeView) => void>();

export function getHomeView(): HomeView {
  return current;
}

export function setHomeView(view: HomeView): void {
  if (current === view) return;
  current = view;
  for (const listener of listeners) listener(view);
}

export function subscribeHomeView(listener: (view: HomeView) => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
