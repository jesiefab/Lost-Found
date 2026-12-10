import { useEffect, useRef, useState } from "react";
import { openItemWindow } from "@/lib/itemWindow";
import type { ItemStatus, PublicItem, SearchPayload } from "@/lib/dsa/types";

const PAGE_SIZE = 20; // cards revealed per scroll step

type Props = {
  payload: SearchPayload | null;
  loading: boolean;
  onOpen: (item: PublicItem) => void;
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
          ? "rounded border border-[#e5b8b2] bg-[#fdf5ee] px-2.5 py-1 text-[12px] font-medium text-[#a32a25] hover:bg-[#fbe9e5]"
          : "rounded border border-[#d9d5c4] bg-[#fdfbf1] px-2.5 py-1 text-[12px] font-medium text-[#3c3c32] shadow-sm hover:bg-white"
      }
    >
      {label}
    </button>
  );
}

function KindBadge({ kind }: { kind: PublicItem["kind"] }) {
  return (
    <span
      className={
        "shrink-0 rounded px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.06em] " +
        (kind === "lost" ? "bg-[#f7e0a8] text-[#7a5312]" : "bg-[#d9e6c9] text-[#2f5a35]")
      }
    >
      {kind}
    </span>
  );
}

function StatusBadge({ status }: { status: ItemStatus }) {
  if (status !== "returned") return <span>{status}</span>;
  return (
    <span className="rounded bg-[#3f7a4c] px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.06em] text-white">
      {status}
    </span>
  );
}

function Card({
  item,
  onOpen,
  onStatus,
  onClaim,
  onDelete,
}: {
  item: PublicItem;
  onOpen: Props["onOpen"];
  onStatus: Props["onStatus"];
  onClaim: Props["onClaim"];
  onDelete: Props["onDelete"];
}) {
  const meta = [item.category, item.location, item.date_iso, item.reporter ? `by ${item.reporter}` : ""]
    .filter(Boolean)
    .join(" · ");

  return (
    <article
      onClick={(event) => {
        // The whole card opens the report window, except for the arrow link and
        // the action buttons, which keep doing their own job.
        if ((event.target as HTMLElement).closest("a,button")) return;
        onOpen(item);
      }}
      className="relative mb-5 cursor-pointer break-inside-avoid rounded-[10px] p-4 shadow-[0_10px_24px_rgba(15,23,42,0.22)]"
      style={{ background: "#f4f1e2" }}
    >
      {item.image_url && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={item.image_url}
          alt={`Photo attached to #${item.id}`}
          loading="lazy"
          className="mb-3 max-h-56 w-full rounded-[6px] border border-[#ddd8c4] object-cover"
        />
      )}

      <div className="flex items-start gap-2">
        <KindBadge kind={item.kind} />
        <h3 className="min-w-0 flex-1 text-[15px] font-bold leading-snug text-[#2c2c24]">
          <button
            type="button"
            onClick={() => onOpen(item)}
            className="text-left hover:underline"
          >
            {item.title}
          </button>
        </h3>
        <span className="flex shrink-0 items-center gap-1.5 text-[11px] text-[#6f6d5c]">
          <StatusBadge status={item.status} />
          <span className="font-mono">#{item.id}</span>
          <button
            type="button"
            onClick={() => openItemWindow(item.id)}
            aria-label={`Open report #${item.id} in its own window`}
            className="relative z-10 text-[#4a7150] hover:text-[#2f5a35]"
          >
            →
          </button>
        </span>
      </div>

      <p className="mt-1.5 font-serif text-[12.5px] leading-snug text-[#6d6b59]">{meta}</p>

      {item.description && (
        <p className="mt-2 whitespace-pre-line font-serif text-[15px] leading-[1.45] text-[#2e2e26]">
          {item.description}
        </p>
      )}

      {item.tags.length > 0 && (
        <p className="mt-2 font-serif text-[11.5px] uppercase tracking-[0.04em] text-[#8b8873]">
          {item.tags.join(" · ")}
        </p>
      )}

      <div className="relative z-10 mt-3 flex flex-wrap gap-1.5">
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

export default function ResultsList({
  payload,
  loading,
  onOpen,
  onStatus,
  onClaim,
  onDelete,
  sort,
}: Props) {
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
      <div className="mb-3 flex flex-wrap items-baseline gap-x-2">
        <h2 className="font-mono text-[11px] uppercase tracking-wider text-white/55">results</h2>
        <span className="text-sm font-semibold text-white">
          {payload?.count ?? 0} {payload?.count === 1 ? "result" : "results"}
        </span>
        {loading && <span className="text-xs text-white/45">searching…</span>}
        <span className="text-xs text-white/50">{note}</span>
      </div>

      {payload && payload.count === 0 && (
        <p
          aria-live="polite"
          className="max-w-2xl rounded-lg border border-dashed border-white/25 px-3 py-6 text-sm text-white/65"
        >
          {payload.note ||
            (payload.mode === "browse"
              ? "The board is empty. Clear sample rows removed everything — report an item to start again."
              : "Nothing matches. Prefix matching means “payo” finds “payong”, but “yong” does not.")}
        </p>
      )}

      <div className="columns-1 gap-5 sm:columns-2 xl:columns-3" aria-live="polite">
        {shown.map((item) => (
          <Card
            key={item.id}
            item={item}
            onOpen={onOpen}
            onStatus={onStatus}
            onClaim={onClaim}
            onDelete={onDelete}
          />
        ))}
      </div>

      {hasMore && (
        <>
          <div ref={sentinelRef} className="h-1" aria-hidden="true" />
          <p className="py-2 text-center text-xs text-white/45">Loading more…</p>
        </>
      )}
    </>
  );
}
