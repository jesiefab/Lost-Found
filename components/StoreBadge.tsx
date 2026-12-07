import type { StoreState } from "@/lib/store/types";

export default function StoreBadge({ store }: { store: StoreState | null }) {
  if (!store) {
    return (
      <span className="rounded bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-600">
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
            ? "rounded bg-amber-100 px-2 py-0.5 text-[10px] font-medium text-amber-900"
            : "rounded bg-emerald-100 px-2 py-0.5 text-[10px] font-medium text-emerald-800"
        }
      >
        source: {degraded ? "snapshot — database unreachable" : store.source}
      </span>
      <span className="text-[11px] text-slate-500">
        {store.reason || (store.writable ? "read-write" : "read-only")}
      </span>
    </>
  );
}
