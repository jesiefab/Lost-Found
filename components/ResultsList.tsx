import { memo } from "react";
import type { ItemStatus, PublicItem, SearchPayload } from "@/lib/dsa/types";
import { showDiagnostics } from "@/lib/flags";

const RENDER_LIMIT = 50; // 275 cards is an INP problem; the count stays exact

type Props = {
  payload: SearchPayload | null;
  loading: boolean;
  onStatus: (item: PublicItem, status: ItemStatus) => void;
  /** Opens Messages and tells the poster this card is theirs. */
  onClaim: (item: PublicItem) => void;
  onDelete: (item: PublicItem) => void;
  /** Only the account that posted an item may return or remove it. */
  canManage: (item: PublicItem) => boolean;
  /** Opens the post: details, poster profile and comments. */
  onOpen: (item: PublicItem) => void;
  /** Shown instead of the default empty text (the personal views). */
  emptyNote?: string;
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
      onClick={(event) => {
        // The card itself opens the post; its actions must not do both.
        event.stopPropagation();
        onClick();
      }}
      className={"action-btn" + (danger ? " action-danger" : "")}
    >
      {label}
    </button>
  );
}

// Rendered once per result; a dialog or toast must not re-render all 50 cards.
const Card = memo(function Card({
  item,
  onStatus,
  onClaim,
  onDelete,
  canManage,
  onOpen,
}: {
  item: PublicItem;
  onStatus: Props["onStatus"];
  onClaim: Props["onClaim"];
  onDelete: Props["onDelete"];
  canManage: Props["canManage"];
  onOpen: Props["onOpen"];
}) {
  return (
    <article
      role="button"
      tabIndex={0}
      aria-label={`Open ${item.title}`}
      onClick={() => onOpen(item)}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          onOpen(item);
        }
      }}
      className="card cursor-pointer transition hover:brightness-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#7a1b1b]/40"
    >
      <div className="flex items-start gap-2">
        <span
          className={
            item.kind === "lost"
              ? "rounded bg-amber-200/80 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-amber-900"
              : "rounded bg-emerald-200/70 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-emerald-900"
          }
        >
          {item.kind}
        </span>
        <h3 className="min-w-0 flex-1 text-[13px] font-semibold leading-snug text-slate-900">
          {item.title}
        </h3>
        <span className="flex shrink-0 items-center gap-1 text-[10px] text-slate-500">
          {item.status === "returned" ? (
            <span className="rounded bg-emerald-600 px-1.5 py-0.5 text-[9.5px] font-bold uppercase tracking-[0.08em] text-white">
              returned
            </span>
          ) : (
            <span>{item.status}</span>
          )}
          <span>· #{item.id} · open →</span>
        </span>
      </div>

      <p className="mt-1 text-[11px] leading-relaxed text-slate-500">
        {[item.category, item.location, item.date_iso, item.reporter ? `by ${item.reporter}` : ""]
          .filter(Boolean)
          .join(" · ")}
      </p>

      {item.description && (
        <p className="mt-1 text-[12.5px] leading-relaxed text-slate-700">{item.description}</p>
      )}

      {item.image && (
        <img
          src={item.image}
          alt={`photo for ${item.title}`}
          loading="lazy"
          className="mt-2 h-36 w-full rounded-md border border-black/10 object-cover"
        />
      )}

      {item.tags.length > 0 && (
        <p className="mt-1.5 flex flex-wrap gap-1">
          {item.tags.map((tag) => (
            <span
              key={tag}
              className="rounded border border-black/[0.06] bg-slate-100/80 px-1.5 py-0.5 text-[10px] text-slate-600"
            >
              {tag}
            </span>
          ))}
        </p>
      )}

      <div className="mt-2.5 flex flex-wrap gap-1.5">
        {/* The poster already has the item, so the claim only appears to others. */}
        {!canManage(item) && (
          <Action label="I think this is mine" onClick={() => onClaim(item)} />
        )}
        {canManage(item) && item.status !== "returned" && (
          <Action label="Returned" onClick={() => onStatus(item, "returned")} />
        )}
        {canManage(item) && <Action label="Delete" onClick={() => onDelete(item)} danger />}
      </div>
    </article>
  );
});

export default function ResultsList({
  payload,
  loading,
  onStatus,
  onClaim,
  onDelete,
  canManage,
  onOpen,
  emptyNote,
}: Props) {
  const shown = payload ? payload.items.slice(0, RENDER_LIMIT) : [];
  // "showing 50 of 502" is useful to anyone; the aside about the panel's
  // numbers is build detail, so it only appears where the panel does.
  const note = !payload
    ? ""
    : payload.count > shown.length
      ? `showing ${shown.length} of ${payload.count}` +
        (showDiagnostics
          ? ` — the panel's numbers describe all ${payload.count}`
          : "")
      : payload.mode === "browse"
        ? "browse order, newest first"
        : "";

  return (
    <>
      <div className="mb-3 flex flex-wrap items-baseline gap-x-2 text-white">
        <h2 className="text-[10px] font-semibold uppercase tracking-[0.14em] text-white/70">
          results
        </h2>
        <span className="text-sm font-semibold drop-shadow-sm">
          {payload?.count ?? 0} {payload?.count === 1 ? "result" : "results"}
        </span>
        {loading && <span className="text-xs text-white/60">searching…</span>}
        <span className="text-xs text-white/70 drop-shadow-sm">{note}</span>
      </div>

      <div className="columns-1 gap-4 sm:columns-2 xl:columns-3" aria-live="polite">
        {payload && payload.count === 0 && (
          <p className="mb-4 break-inside-avoid rounded-lg border border-black/10 bg-[#fdfbf3]/95 px-3 py-6 text-sm text-slate-600 shadow-sm">
            {emptyNote ??
              (payload.mode === "browse"
                ? "The board is empty. Clear sample rows removed everything — report an item to start again."
                : "Nothing matches. Prefix matching means “payo” finds “payong”, but “yong” does not.")}
          </p>
        )}

        {shown.map((item) => (
          <Card
            key={item.id}
            item={item}
            onStatus={onStatus}
            onClaim={onClaim}
            onDelete={onDelete}
            canManage={canManage}
            onOpen={onOpen}
          />
        ))}
      </div>
    </>
  );
}
