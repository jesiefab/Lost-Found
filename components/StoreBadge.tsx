import type { StoreState } from "@/lib/store/types";

export default function StoreBadge({ store }: { store: StoreState | null }) {
  if (!store) {
    return (
      <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700">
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
            ? "rounded-full bg-amber-100 px-2.5 py-1 text-xs font-medium text-amber-900"
            : "rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-800"
        }
      >
        source: {degraded ? "snapshot — database unreachable" : store.source}
      </span>
      <span className="text-xs text-slate-500">
        {store.reason || (store.writable ? "read-write" : "read-only")}
      </span>
    </>
  );
}
