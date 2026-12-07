"use client";

import { useEffect, useState, type FormEvent } from "react";
import type { Comment, CommentsRead } from "@/lib/comments";
import type { PublicItem } from "@/lib/dsa/types";
import { displayNameOf, type SessionUser } from "@/lib/session";

type Props = {
  open: boolean;
  item: PublicItem | null;
  user: SessionUser | null;
  onClose: () => void;
  onOpenProfile: (name: string) => void;
  onSignIn: () => void;
};

function when(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleString([], {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

function Avatar({ name, src, size = 32 }: { name: string; src?: string; size?: number }) {
  if (src) {
    return (
      <img
        src={src}
        alt=""
        className="shrink-0 rounded-full object-cover"
        style={{ width: size, height: size }}
      />
    );
  }
  return (
    <span
      className="flex shrink-0 items-center justify-center rounded-full bg-[#f3ded6] text-[12px] font-bold uppercase text-[#8d1f1f]"
      style={{ width: size, height: size }}
      aria-hidden="true"
    >
      {(name.trim().charAt(0) || "?").toUpperCase()}
    </span>
  );
}

export default function ItemDialog({
  open,
  item,
  user,
  onClose,
  onOpenProfile,
  onSignIn,
}: Props) {
  const [comments, setComments] = useState<Comment[]>([]);
  const [available, setAvailable] = useState(true);
  const [note, setNote] = useState("");
  const [loading, setLoading] = useState(false);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [profile, setProfile] = useState<{ bio: string; avatar: string } | null>(null);

  const itemId = item?.id ?? null;
  const reporter = item?.reporter?.trim() ?? "";

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  useEffect(() => {
    if (!open || itemId === null) return;
    let cancelled = false;
    setLoading(true);
    setError("");
    setDraft("");
    fetch(`/api/comments?item_id=${itemId}`, { cache: "no-store" })
      .then((response) => response.json() as Promise<CommentsRead>)
      .then((data) => {
        if (cancelled) return;
        setComments(data.comments ?? []);
        setAvailable(data.available !== false);
        setNote(data.note ?? "");
      })
      .catch(() => {
        if (cancelled) return;
        setComments([]);
        setAvailable(false);
        setNote("comments could not be loaded");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, itemId]);

  // The poster's picture is not on the row; it comes from the board's public
  // profile registry, so an edited picture shows here for everyone.
  useEffect(() => {
    if (!open || !reporter) {
      setProfile(null);
      return;
    }
    let cancelled = false;
    setProfile(null);
    fetch(`/api/profiles?name=${encodeURIComponent(reporter)}`, { cache: "no-store" })
      .then((response) => (response.ok ? response.json() : { profiles: {} }))
      .then((data: { profiles?: Record<string, { bio: string; avatar: string }> }) => {
        if (!cancelled) setProfile(data.profiles?.[reporter.toLowerCase()] ?? null);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [open, reporter]);

  if (!open || !item) return null;

  async function submit(event: FormEvent) {
    event.preventDefault();
    const body = draft.trim();
    if (!body || itemId === null) return;
    setSending(true);
    setError("");
    try {
      const response = await fetch("/api/comments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ item_id: itemId, body }),
      });
      const data = (await response.json()) as { comment?: Comment; error?: string };
      if (!response.ok || !data.comment) {
        throw new Error(data.error ?? "the comment was not saved");
      }
      setComments((previous) => [...previous, data.comment as Comment]);
      setDraft("");
    } catch (caught) {
      setError((caught as Error).message);
    } finally {
      setSending(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-40 overflow-y-auto bg-black/35 px-3 py-6 backdrop-blur-[1px] sm:px-6 sm:py-10"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`${item.title} — post details`}
        className="mx-auto w-full max-w-2xl overflow-hidden rounded-2xl border border-black/10 bg-[#fdf8f1] shadow-[0_24px_60px_rgba(0,0,0,0.35)]"
      >
        <header className="flex items-start gap-3 border-b border-black/10 px-5 py-4">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <span
                className={
                  item.kind === "lost"
                    ? "rounded bg-amber-200/80 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-amber-900"
                    : "rounded bg-emerald-200/70 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-emerald-900"
                }
              >
                {item.kind}
              </span>
              {item.status === "returned" ? (
                <span className="rounded bg-emerald-600 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white">
                  returned
                </span>
              ) : (
                <span className="text-[11px] font-medium uppercase tracking-wide text-[#8d5a55]">
                  {item.status}
                </span>
              )}
              <span className="text-[11px] font-medium uppercase tracking-wide text-[#8d5a55]">
                #{item.id}
              </span>
            </div>
            <h2 className="mt-1 text-[19px] font-bold leading-snug text-[#3b0d0d]">{item.title}</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close post"
            className="shrink-0 rounded-full p-2 text-slate-500 transition hover:bg-black/[0.06]"
          >
            <svg viewBox="0 0 24 24" aria-hidden="true" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round">
              <path d="M6 6l12 12M18 6 6 18" />
            </svg>
          </button>
        </header>

        <div className="max-h-[min(72vh,640px)] overflow-y-auto px-5 py-4">
          {item.image && (
            <img
              src={item.image}
              alt={`photo for ${item.title}`}
              className="mb-3 max-h-64 w-full rounded-xl border border-black/10 object-cover"
            />
          )}

          {item.description && (
            <p className="text-[13.5px] leading-relaxed text-slate-700">{item.description}</p>
          )}

          <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1.5 text-[12.5px]">
            {[
              ["Category", item.category],
              ["Location", item.location],
              ["Date", item.date_iso],
              ["Status", item.status],
            ].map(([label, value]) => (
              <div key={label} className="min-w-0">
                <dt className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[#a9827d]">
                  {label}
                </dt>
                <dd className="truncate text-[#3b0d0d]">{value || "—"}</dd>
              </div>
            ))}
          </dl>

          {item.tags.length > 0 && (
            <p className="mt-2 flex flex-wrap gap-1">
              {item.tags.map((tag) => (
                <span
                  key={tag}
                  className="rounded border border-black/[0.06] bg-[#f5ece2] px-1.5 py-0.5 text-[10px] text-[#7a4a45]"
                >
                  {tag}
                </span>
              ))}
            </p>
          )}

          <button
            type="button"
            onClick={() => onOpenProfile(item.reporter || "Unknown poster")}
            className="mt-4 flex w-full items-center gap-2.5 rounded-xl border border-black/10 bg-white/70 px-3 py-2 text-left transition hover:bg-white"
          >
            <Avatar name={item.reporter || "?"} src={profile?.avatar} size={36} />
            <span className="min-w-0 flex-1">
              <span className="block text-[10px] font-semibold uppercase tracking-[0.12em] text-[#a9827d]">
                posted by
              </span>
              <span className="block truncate text-[14px] font-semibold text-[#3b0d0d]">
                {item.reporter || "Unknown poster"}
              </span>
            </span>
            <span className="shrink-0 text-[11px] font-medium text-[#8d1f1f]">View profile →</span>
          </button>

          <section className="mt-5" aria-label="Comments">
            <div className="flex items-baseline gap-2">
              <h3 className="text-[13px] font-bold text-[#4a0f0f]">Comments</h3>
              <span className="text-[11px] text-[#a9827d]">
                {loading ? "loading…" : `${comments.length}`}
              </span>
            </div>

            {!available && note && (
              <p className="mt-2 rounded-lg border border-amber-300/70 bg-amber-50 px-3 py-2 text-[12px] leading-relaxed text-amber-900">
                {note}
              </p>
            )}

            {comments.length === 0 && available && !loading ? (
              <p className="mt-2 text-[12.5px] text-[#8d5a55]">
                No comments yet — ask the poster a question below.
              </p>
            ) : (
              <ul className="mt-2 space-y-2.5">
                {comments.map((comment) => (
                  <li key={comment.id} className="flex gap-2.5">
                    <Avatar name={comment.author_name} size={30} />
                    <div className="min-w-0 flex-1 rounded-lg bg-[#fbeae7] px-3 py-2">
                      <p className="flex flex-wrap items-baseline gap-x-2">
                        <span className="text-[12.5px] font-semibold text-[#3b0d0d]">
                          {comment.author_name || "Someone"}
                        </span>
                        <span className="text-[10.5px] text-[#a9827d]">
                          {when(comment.created_at)}
                        </span>
                      </p>
                      <p className="mt-0.5 whitespace-pre-wrap text-[13px] leading-snug text-[#3b0d0d]">
                        {comment.body}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            )}

            {user ? (
              <form onSubmit={submit} className="mt-3">
                <label className="sr-only" htmlFor="comment-draft">
                  Write a comment
                </label>
                <textarea
                  id="comment-draft"
                  value={draft}
                  onChange={(event) => setDraft(event.target.value)}
                  rows={2}
                  maxLength={1200}
                  placeholder={`Comment as ${displayNameOf(user)}…`}
                  className="w-full resize-y rounded-xl border border-black/10 bg-white px-3 py-2 text-[13px] text-slate-800 shadow-sm outline-none placeholder:text-[#c99a92] focus:border-red-800/40 focus:ring-2 focus:ring-red-800/10"
                />
                {error && <p className="mt-1 text-[12px] text-red-700">{error}</p>}
                <button
                  type="submit"
                  disabled={sending || !draft.trim()}
                  className="mt-2 rounded-md bg-[#5d1414] px-3.5 py-1.5 text-xs font-semibold text-white shadow-sm transition hover:bg-[#4a0f0f] disabled:opacity-50"
                >
                  {sending ? "Posting…" : "Post comment"}
                </button>
              </form>
            ) : (
              <button
                type="button"
                onClick={onSignIn}
                className="mt-3 rounded-md bg-[#5d1414] px-3.5 py-1.5 text-xs font-semibold text-white shadow-sm transition hover:bg-[#4a0f0f]"
              >
                Sign in to comment
              </button>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
