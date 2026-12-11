import type { StoreState } from "@/lib/store/types";

export default function StoreBadge({ store }: { store: StoreState | null }) {
  if (!store) {
    return (
      <span className="rounded-full bg-olive/10 px-2.5 py-1 text-xs font-medium text-ink/60">
        source: …
      </span>
    );
  }

  const degraded = Boolean(store.degraded);
  return (
    <>
      <span
        className={
          degraded
            ? "rounded-full bg-red/12 px-2.5 py-1 text-xs font-medium text-red-deep"
            : "rounded-full bg-olive/12 px-2.5 py-1 text-xs font-medium text-olive"
        }
      >
        source: {degraded ? "snapshot — database unreachable" : store.source}
      </span>
      <span className="text-xs text-ink/50">
        {store.reason || (store.writable ? "read-write" : "read-only")}
      </span>
    </>
  );
}
