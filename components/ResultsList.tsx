import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { ItemStatus, PublicItem, SearchPayload } from "@/lib/dsa/types";

const PAGE_SIZE = 20; // cards revealed per scroll step

type Props = {
  payload: SearchPayload | null;
  loading: boolean;
  onStatus: (item: PublicItem, status: ItemStatus) => void;
  onClaim: (item: PublicItem) => void;
  onDelete: (item: PublicItem) => void;
  sort?: string;
};

function Action({
  label,
  onClick,
  danger = false,
}: {
  label: string;
  onClick: () => void;
  danger?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={
        danger
          ? "rounded border border-red-200 px-2 py-0.5 text-[11px] font-medium text-red-700 hover:bg-red-50"
          : "rounded border border-slate-300 px-2 py-0.5 text-[11px] font-medium text-slate-700 hover:bg-slate-100"
      }
    >
      {label}
    </button>
  );
}

function Card({
  item,
  onStatus,
  onClaim,
  onDelete,
}: {
  item: PublicItem;
  onStatus: Props["onStatus"];
  onClaim: Props["onClaim"];
  onDelete: Props["onDelete"];
}) {
  return (
    <article className="relative rounded-lg border border-slate-200 bg-white p-3 shadow-sm transition hover:border-slate-300 hover:shadow">
      <div className="flex flex-wrap items-start gap-2">
        <span
          className={
            item.kind === "lost"
              ? "rounded bg-amber-100 px-1.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-amber-800"
              : "rounded bg-emerald-100 px-1.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-emerald-800"
          }
        >
          {item.kind}
        </span>
        <h3 className="min-w-0 flex-1 text-sm font-semibold leading-snug">
          <Link href={`/items/${item.id}`} className="hover:underline after:absolute after:inset-0">{item.title}</Link>
        </h3>
        <span className="rounded-full border border-slate-200 px-2 py-0.5 text-[11px] text-slate-600">
          {item.status} · #{item.id}
        </span>
      </div>

      <p className="mt-1 text-xs text-slate-500">
        {[item.category, item.location, item.date_iso, item.reporter ? `by ${item.reporter}` : ""]
          .filter(Boolean)
          .join(" · ")}
      </p>

      {item.description && (
        <p className="mt-1 line-clamp-2 text-sm text-slate-700">{item.description}</p>
      )}

      {item.tags.length > 0 && (
        <p className="mt-1 flex flex-wrap gap-1">
          {item.tags.map((tag) => (
            <span
              key={tag}
              className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-600"
            >
              {tag}
            </span>
          ))}
        </p>
      )}

      <div className="relative z-10 mt-2 flex flex-wrap gap-1.5">
        {!item.mine && item.kind !== "lost" && (
          <Action label="I think this is mine" onClick={() => onClaim(item)} />
        )}
        {item.mine && (
          <>
            <Action label="Returned" onClick={() => onStatus(item, "returned")} />
            <Action label="Delete" onClick={() => onDelete(item)} danger />
          </>
        )}
      </div>
    </article>
  );
}

export default function ResultsList({ payload, loading, onStatus, onClaim, onDelete, sort }: Props) {
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const sentinelRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
  }, [payload]);

  const cap = payload ? payload.items.length : 0;
  const shown = payload ? payload.items.slice(0, Math.min(visibleCount, cap)) : [];
  const hasMore = visibleCount < cap;

  useEffect(() => {
    const sentinel = sentinelRef.current;
    if (!sentinel || !hasMore) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setVisibleCount((count) => Math.min(count + PAGE_SIZE, cap));
        }
      },
      { rootMargin: "200px" },
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [hasMore, cap]);

  const note = !payload
    ? ""
    : payload.count > shown.length
      ? `showing ${shown.length} of ${payload.count} — the panel's numbers describe all ${payload.count}`
      : payload.mode === "browse"
        ? `browse order, ${sort === "oldest" ? "oldest first" : "newest first"}`
        : "";

  return (
    <>
      <div className="mb-2 flex flex-wrap items-baseline gap-x-2">
        <h2 className="panel-label">results</h2>
        <span className="text-sm font-semibold">
          {payload?.count ?? 0} {payload?.count === 1 ? "result" : "results"}
        </span>
        {loading && <span className="text-xs text-slate-400">searching…</span>}
        <span className="text-xs text-slate-500">{note}</span>
      </div>

      <div className="space-y-2" aria-live="polite">
        {payload && payload.count === 0 && (
          <p className="rounded-lg border border-dashed border-slate-300 px-3 py-6 text-sm text-slate-500">
            {payload.note ||
              (payload.mode === "browse"
                ? "The board is empty. Clear sample rows removed everything — report an item to start again."
                : "Nothing matches. Prefix matching means “payo” finds “payong”, but “yong” does not.")}
          </p>
        )}

        {shown.map((item) => (
          <Card key={item.id} item={item} onStatus={onStatus} onClaim={onClaim} onDelete={onDelete} />
        ))}

        {hasMore && (
          <>
            <div ref={sentinelRef} className="h-1" aria-hidden="true" />
            <p className="py-2 text-center text-xs text-slate-400">Loading more…</p>
          </>
        )}
      </div>
    </>
  );
}
