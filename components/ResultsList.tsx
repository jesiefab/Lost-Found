"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { openItemWindow } from "@/lib/itemWindow";
import { getSidebarCollapsed, subscribeSidebarCollapsed } from "@/lib/sidebarState";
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
          ? "rounded border border-brick/30 bg-red/5 px-2.5 py-1 text-[12px] font-medium text-brick hover:bg-red/10"
          : "rounded border border-olive/20 bg-paper/80 px-2.5 py-1 text-[12px] font-medium text-ink/80 shadow-sm hover:bg-paper"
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
        (kind === "lost" ? "bg-red text-paper" : "bg-olive text-paper")
      }
    >
      {kind}
    </span>
  );
}

function StatusBadge({ status }: { status: ItemStatus }) {
  if (status !== "returned") return <span>{status}</span>;
  return (
    <span className="rounded bg-olive-deep px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.06em] text-paper">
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
      className="relative cursor-pointer rounded-[10px] bg-cream p-4 shadow-[0_10px_24px_rgba(27,32,18,0.18)]"
    >
      {item.image_url && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={item.image_url}
          alt={`Photo attached to #${item.id}`}
          loading="lazy"
          className="mb-3 max-h-56 w-full rounded-[6px] border border-olive/20 object-cover"
        />
      )}

      <div className="flex items-start gap-2">
        <KindBadge kind={item.kind} />
        <h3 className="min-w-0 flex-1 text-[15px] font-bold leading-snug text-ink">
          <button
            type="button"
            onClick={() => onOpen(item)}
            className="text-left hover:underline"
          >
            {item.title}
          </button>
        </h3>
        <span className="flex shrink-0 items-center gap-1.5 text-[11px] text-ink/55">
          <StatusBadge status={item.status} />
          <span className="font-mono">#{item.id}</span>
          <button
            type="button"
            onClick={() => openItemWindow(item.id)}
            aria-label={`Open report #${item.id} in its own window`}
            className="relative z-10 text-olive hover:text-olive-deep"
          >
            →
          </button>
        </span>
      </div>

      <p className="mt-1.5 font-serif text-[12.5px] leading-snug text-ink/60">{meta}</p>

      {item.description && (
        <p className="mt-2 whitespace-pre-line font-serif text-[15px] leading-[1.45] text-ink/85">
          {item.description}
        </p>
      )}

      {item.tags.length > 0 && (
        <p className="mt-2 font-serif text-[11.5px] uppercase tracking-[0.04em] text-ink/45">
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

  // Cards are dealt across the columns in reading order, so the list loads left
  // to right while every card keeps its own height. The grid classes decide how
  // many columns there are; the count is read back from what they rendered, so
  // the breakpoints live in one place only.
  // Zero until the grid has been measured, so a wrong column count is never
  // painted.
  const [columns, setColumns] = useState(0);
  const gridRef = useRef<HTMLDivElement | null>(null);

  // A collapsed rail leaves more room, so the grid gains one column: three
  // while the rail is open, four while it is closed.
  const [railCollapsed, setRailCollapsed] = useState(getSidebarCollapsed);
  useEffect(() => subscribeSidebarCollapsed(setRailCollapsed), []);

  useLayoutEffect(() => {
    const grid = gridRef.current;
    if (!grid) return;
    const read = () => {
      const tracks = getComputedStyle(grid).gridTemplateColumns;
      const count = tracks && tracks !== "none" ? tracks.split(" ").filter(Boolean).length : 1;
      setColumns((current) => (current === count ? current : count));
    };
    read();
    const observer = new ResizeObserver(read);
    observer.observe(grid);
    // A width change that comes from the window also re-reads the grid, in case
    // the observer is paused while the tab is hidden.
    window.addEventListener("resize", read);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", read);
    };
    // The rail width changes the column classes, which can change the count
    // without a size change on the grid itself.
  }, [railCollapsed]);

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

  const stacks: PublicItem[][] = Array.from({ length: columns }, () => []);
  if (columns > 0) {
    shown.forEach((item, index) => stacks[index % columns].push(item));
  }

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
        <h2 className="font-mono text-[11px] uppercase tracking-wider text-paper/55">results</h2>
        <span className="text-sm font-semibold text-paper">
          {payload?.count ?? 0} {payload?.count === 1 ? "result" : "results"}
        </span>
        {loading && <span className="text-xs text-paper/45">searching…</span>}
        <span className="text-xs text-paper/50">{note}</span>
      </div>

      {payload && payload.count === 0 && (
        <p
          aria-live="polite"
          className="max-w-2xl rounded-lg border border-dashed border-paper/25 px-3 py-6 text-sm text-paper/65"
        >
          {payload.note ||
            (payload.mode === "browse"
              ? "The board is empty. Clear sample rows removed everything — report an item to start again."
              : "Nothing matches. Prefix matching means “payo” finds “payong”, but “yong” does not.")}
        </p>
      )}

      <div
        ref={gridRef}
        className={
          "grid grid-cols-1 items-start gap-x-5 sm:grid-cols-2 " +
          (railCollapsed ? "lg:grid-cols-3 xl:grid-cols-4" : "xl:grid-cols-3")
        }
        aria-live="polite"
      >
        {stacks.map((stack, columnIndex) => (
          <div key={columnIndex} className="flex flex-col gap-5">
            {stack.map((item) => (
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
        ))}
      </div>

      {hasMore && (
        <>
          <div ref={sentinelRef} className="h-1" aria-hidden="true" />
          <p className="py-2 text-center text-xs text-paper/45">Loading more…</p>
        </>
      )}
    </>
  );
}
