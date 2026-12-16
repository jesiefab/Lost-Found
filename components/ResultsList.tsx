"use client";

import { createLayout, type AutoLayout } from "animejs";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { openItemWindow } from "@/lib/itemWindow";
import { getSidebarCollapsed, subscribeSidebarCollapsed } from "@/lib/sidebarState";
import ReportImage from "./ReportImage";
import type { ItemStatus, PublicItem, SearchPayload } from "@/lib/dsa/types";

const PAGE_SIZE = 50; // cards revealed per scroll step
const MOVE_MS = 720;
const ENTER_MS = 620;
const LEAVE_MS = 360;
const ENTER_COLUMN_DELAY_MS = 55;
const LEAVE_CLEANUP_MS = 460;
// Mobile widths use a minimum card width; COLUMN_GAP matches `gap-5` below.
const MIN_COLUMN_WIDTH = 250;
const COLUMN_GAP = 20;
const RAIL_SETTLE_MS = 220;

// Columns for the desktop board with the sidebar closed. Wider screens add
// columns in steps; from 2560px up, each extra 320px adds one more column.
function closedDesktopColumns(viewportWidth: number): number {
  if (viewportWidth >= 2560) return 8 + Math.floor((viewportWidth - 2560) / 320);
  if (viewportWidth >= 2304) return 7;
  if (viewportWidth >= 2048) return 6;
  if (viewportWidth >= 1600) return 5;
  if (viewportWidth >= 1280) return 4;
  if (viewportWidth >= 1024) return 3;
  return 2;
}

type Entry = { item: PublicItem; exiting?: boolean };
type Model = { columns: number; stacks: Entry[][] };

type Props = {
  payload: SearchPayload | null;
  loading: boolean;
  onOpen: (item: PublicItem) => void;
  onStatus: (item: PublicItem, status: ItemStatus) => void;
  onClaim: (item: PublicItem) => void;
  onDelete: (item: PublicItem) => void;
  sort?: string;
};

function deal(items: PublicItem[], columns: number): PublicItem[][] {
  const stacks: PublicItem[][] = Array.from({ length: columns }, () => []);
  items.forEach((item, index) => stacks[index % columns].push(item));
  return stacks;
}

function activeKey(model: Model): string {
  const ids: number[] = [];
  model.stacks.forEach((stack) => {
    stack.forEach((entry) => {
      if (!entry.exiting) ids.push(entry.item.id);
    });
  });
  return `${model.columns}:${ids.join(",")}`;
}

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
  exiting = false,
  onOpen,
  onStatus,
  onClaim,
  onDelete,
}: {
  item: PublicItem;
  exiting?: boolean;
  onOpen: Props["onOpen"];
  onStatus: Props["onStatus"];
  onClaim: Props["onClaim"];
  onDelete: Props["onDelete"];
}) {
  const meta = [item.category, item.location, item.date_iso, item.reporter ? `by ${item.reporter}` : ""]
    .filter(Boolean)
    .join(" · ");
  const photos =
    item.image_urls && item.image_urls.length > 0
      ? item.image_urls
      : item.image_url
        ? [item.image_url]
        : [];
  const photoTile =
    "h-full w-full rounded-none border-0 bg-[#e9e9e6]";

  return (
    <article
      data-result-card=""
      data-layout-id={String(item.id)}
      onClick={(event) => {
        // The whole card opens the report window, except for the arrow link and
        // the action buttons, which keep doing their own job.
        if ((event.target as HTMLElement).closest("a,button")) return;
        onOpen(item);
      }}
      className={
        "relative cursor-pointer rounded-[10px] shadow-[0_10px_24px_rgba(27,32,18,0.18)]" +
        (exiting ? " hidden" : "")
      }
    >
      {/* Photos run edge to edge at the top; the text card below overlaps
          their bottom edge and uses the full column width. One photo fills
          the block, two sit side by side, and more show two plus a "+N" tile. */}
      {photos.length === 1 && (
        <ReportImage
          src={photos[0]}
          alt={`Photo attached to #${item.id}`}
          boxClassName="aspect-video rounded-[10px] border border-olive/20"
          className="h-full w-full object-cover"
          loadingClassName=""
        />
      )}
      {photos.length === 2 && (
        <div className="grid aspect-video grid-cols-2 grid-rows-1 overflow-hidden rounded-[10px] border border-olive/20 bg-[#e9e9e6]">
          {photos.map((src, index) => (
            <ReportImage
              key={src}
              src={src}
              alt={`Photo ${index + 1} of #${item.id}`}
              boxClassName={photoTile}
              className="h-full w-full object-cover"
              loadingClassName=""
            />
          ))}
        </div>
      )}
      {photos.length >= 3 && (
        <div className="grid aspect-[4/3] grid-cols-2 grid-rows-2 overflow-hidden rounded-[10px] border border-olive/20 bg-[#e9e9e6]">
          {photos.slice(0, 2).map((src, index) => (
            <ReportImage
              key={src}
              src={src}
              alt={`Photo ${index + 1} of #${item.id}`}
              boxClassName={photoTile}
              className="h-full w-full object-cover"
              loadingClassName=""
            />
          ))}
          <div className="relative col-span-2 h-full w-full overflow-hidden">
            <ReportImage
              src={photos[2]}
              alt={`Photo 3 of #${item.id}`}
              boxClassName={photoTile}
              className="h-full w-full object-cover"
              loadingClassName=""
            />
            {photos.length > 3 && (
              <span className="absolute inset-0 flex items-center justify-center bg-ink/70 font-serif text-4xl font-bold text-paper">
                +{photos.length - 3}
              </span>
            )}
          </div>
        </div>
      )}

      <div
        className={
          "relative z-10 rounded-[10px] bg-cream p-4 " +
          (photos.length > 0 ? "-mt-3" : "")
        }
      >
        <div className="flex items-start gap-2">
          <KindBadge kind={item.kind} />
          <h3 className="min-w-0 flex-1 text-[15px] font-bold leading-snug text-ink">
            <button
              type="button"
              onClick={() => onOpen(item)}
              className="text-left hover:underline"
            >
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

        <h3 className="mt-1.5 min-w-0 flex-1 text-[15px] font-bold leading-snug text-ink">
            {item.title}
        </h3>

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
          {!item.mine && item.kind !== "lost" && item.status !== "returned" && (
            <Action label="I think this is mine" onClick={() => onClaim(item)} />
          )}
          {item.mine && (
            <>
              <Action label="Returned" onClick={() => onStatus(item, "returned")} />
              <Action label="Delete" onClick={() => onDelete(item)} danger />
            </>
          )}
        </div>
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
  const rootRef = useRef<HTMLDivElement | null>(null);
  const layoutRef = useRef<AutoLayout | null>(null);
  const modelRef = useRef<Model>({ columns: 0, stacks: [] });
  const payloadRef = useRef<SearchPayload | null>(payload);
  const lastAnimatedRef = useRef<string | null>(null);
  const exitTimerRef = useRef<number | null>(null);

  const [model, setModel] = useState<Model>({ columns: 0, stacks: [] });
  const [columns, setColumns] = useState(0);
  const [railCollapsed, setRailCollapsed] = useState(getSidebarCollapsed);
  const startedRef = useRef(false);

  useEffect(() => subscribeSidebarCollapsed(setRailCollapsed), []);

  // The column count follows the screen width. On desktop, the closed-sidebar
  // count is reduced by one while the rail is open. Mobile widths fit as many
  // columns as the board width allows. The short wait lets the rail finish
  // sliding before the cards rearrange.
  useLayoutEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    let timer: number | null = null;
    const measure = () => {
      const width = root.clientWidth;
      if (width <= 0) return;
      const viewportWidth = window.innerWidth;
      const next =
        viewportWidth >= 768
          ? Math.max(
              1,
              closedDesktopColumns(viewportWidth) - (railCollapsed ? 0 : 1),
            )
          : Math.max(
              1,
              Math.floor((width + COLUMN_GAP) / (MIN_COLUMN_WIDTH + COLUMN_GAP)),
            );
      setColumns((current) => (current === next ? current : next));
    };
    const schedule = () => {
      if (timer !== null) window.clearTimeout(timer);
      timer = window.setTimeout(measure, RAIL_SETTLE_MS);
    };
    if (!startedRef.current) {
      startedRef.current = true;
      measure();
    } else {
      schedule();
    }
    const observer = new ResizeObserver(schedule);
    observer.observe(root);
    return () => {
      if (timer !== null) window.clearTimeout(timer);
      observer.disconnect();
    };
  }, [railCollapsed]);

  // Anime.js layout replaces the grid: cards entering, leaving and swapping
  // columns are animated from the state recorded before each DOM change.
  useLayoutEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const layout = createLayout(root, {
      children: "[data-result-card]",
      duration: MOVE_MS,
      ease: "inOut(3)",
      enterFrom: {
        opacity: 0,
        transform: "translateY(34px) scale(.92)",
        duration: ENTER_MS,
        // Cards enter in a soft left-to-right wave across the columns.
        delay: (target) => {
          if (!(target instanceof HTMLElement)) return 0;
          const column = target.parentElement;
          const parent = column?.parentElement;
          if (!column || !parent) return 0;
          const index = Array.prototype.indexOf.call(parent.children, column);
          return index > 0 ? Math.min(index, 4) * ENTER_COLUMN_DELAY_MS : 0;
        },
        ease: "out(3)",
      },
      leaveTo: {
        opacity: 0,
        transform: "translateY(8px) scale(.9)",
        duration: LEAVE_MS,
        ease: "inOut(2)",
      },
      swapAt: { opacity: 1 },
    });
    layoutRef.current = layout;
    return () => {
      layoutRef.current = null;
      layout.revert();
    };
  }, []);

  // Build the rendered stacks from the payload. Cards that disappear stay one
  // beat as hidden entries so the layout can animate them out.
  useLayoutEffect(() => {
    if (columns <= 0) return;
    const payloadChanged = payloadRef.current !== payload;
    if (payloadChanged) payloadRef.current = payload;

    const limit = payloadChanged ? PAGE_SIZE : visibleCount;
    const cap = payload ? payload.items.length : 0;
    const listed = payload ? payload.items.slice(0, Math.min(limit, cap)) : [];

    const current = modelRef.current;
    const sameColumns = current.columns === columns && current.stacks.length === columns;
    const nextStacks: Entry[][] = deal(listed, columns).map((stack) =>
      stack.map((item) => ({ item })),
    );

    let exitingCount = 0;
    if (sameColumns) {
      const nextIds = new Set(listed.map((item) => item.id));
      current.stacks.forEach((stack, columnIndex) => {
        stack.forEach((entry) => {
          if (entry.exiting || nextIds.has(entry.item.id)) return;
          const ghost: Entry = { item: entry.item, exiting: true };
          nextStacks[columnIndex]?.push(ghost);
          exitingCount += 1;
        });
      });
    }

    const next: Model = { columns, stacks: nextStacks };
    const structural =
      activeKey(next) !== activeKey(current) || !sameColumns || exitingCount > 0;
    if (!structural && !payloadChanged) return;

    if (structural) {
      const layout = layoutRef.current;
      if (layout) {
        // Only settle a running timeline: calling complete() on an already
        // finished one re-applies stale inline transforms before record().
        if (rootRef.current?.classList.contains("is-animated")) layout.timeline?.complete();
        layout.record();
      }
    }
    modelRef.current = next;
    setModel(next);
    if (payloadChanged) setVisibleCount(PAGE_SIZE);
  }, [payload, visibleCount, columns]);

  const modelKey = activeKey(model);

  useLayoutEffect(() => {
    const layout = layoutRef.current;
    if (!layout || model.columns <= 0) return;
    if (lastAnimatedRef.current === modelKey) return;
    lastAnimatedRef.current = modelKey;
    layout.animate();

    const exits = model.stacks.flatMap((stack) =>
      stack.filter((entry) => entry.exiting).map((entry) => entry.item.id),
    );
    if (!exits.length) return;
    if (exitTimerRef.current !== null) window.clearTimeout(exitTimerRef.current);
    exitTimerRef.current = window.setTimeout(() => {
      exitTimerRef.current = null;
      const current = modelRef.current;
      const cleaned: Model = {
        columns: current.columns,
        stacks: current.stacks.map((stack) =>
          stack.filter((entry) => !(entry.exiting && exits.includes(entry.item.id))),
        ),
      };
      modelRef.current = cleaned;
      setModel(cleaned);
    }, LEAVE_CLEANUP_MS);
  }, [model, modelKey]);

  useEffect(
    () => () => {
      if (exitTimerRef.current !== null) window.clearTimeout(exitTimerRef.current);
    },
    [],
  );

  const cap = payload ? payload.items.length : 0;
  const shown = payload ? payload.items.slice(0, Math.min(visibleCount, cap)) : [];
  const hasMore = visibleCount < cap;

  useEffect(() => {
    const sentinel = sentinelRef.current;
    if (!sentinel || !hasMore) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries[0]?.isIntersecting) return;
        // Cards sit out of flow while the layout animates, so the sentinel can
        // look close to the viewport before the new cards settle.
        if (rootRef.current?.classList.contains("is-animated")) return;
        setVisibleCount((count) => Math.min(count + PAGE_SIZE, cap));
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

      <div ref={rootRef} className="flex w-full items-start gap-5" aria-live="polite">
        {model.stacks.map((stack, columnIndex) => (
          <div key={columnIndex} className="flex min-w-0 flex-1 flex-col gap-5">
            {stack.map((entry) => (
              <Card
                key={entry.item.id}
                item={entry.item}
                exiting={entry.exiting}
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
