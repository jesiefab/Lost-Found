"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import type { ItemStatus, PublicItem } from "@/lib/dsa/types";
import EditItemDialog, { type EditValues } from "./EditItemDialog";
import { useItemComments } from "./useItemComments";

type Props = {
  item: PublicItem | null;
  onClose: () => void;
  signedIn: boolean;
  userName: string;
  onSignIn: () => void;
  onStatus: (item: PublicItem, status: ItemStatus) => void;
  onClaim: (item: PublicItem) => void;
  onDelete: (item: PublicItem) => void;
  onSave: (item: PublicItem, values: EditValues) => Promise<void>;
  onMessage: (item: PublicItem, body: string) => Promise<void>;
};

const LABEL = "text-[10px] font-bold uppercase tracking-[0.12em] text-[#a4645a]";
const ACTION = "rounded-md px-3 py-1.5 text-[12px] font-semibold transition";
const ACTION_QUIET = `${ACTION} border border-[#d9d5c4] bg-[#fdfbf1] text-[#3c3c32] hover:bg-white`;
const ACTION_DANGER = `${ACTION} border border-[#e5b8b2] bg-[#fdf5ee] text-[#a32a25] hover:bg-[#fbe9e5]`;
const ACTION_PRIMARY = `${ACTION} text-white hover:brightness-110`;

function initials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return "?";
  return words
    .slice(0, 2)
    .map((word) => word[0]?.toUpperCase() ?? "")
    .join("");
}

export default function ItemModal({
  item,
  onClose,
  signedIn,
  userName,
  onSignIn,
  onStatus,
  onClaim,
  onDelete,
  onSave,
  onMessage,
}: Props) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  // Only a click that starts on the backdrop should dismiss the card, so a
  // drag that begins inside the card (selecting text) never closes it.
  const backdropDown = useRef(false);
  const [editing, setEditing] = useState(false);
  const [composing, setComposing] = useState(false);
  const [messageDraft, setMessageDraft] = useState("");
  const [messageSending, setMessageSending] = useState(false);
  const [messageError, setMessageError] = useState("");
  const comments = useItemComments(item ? item.id : null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (item) {
      if (!dialog.open) dialog.showModal();
    } else if (dialog.open) {
      dialog.close();
    }
  }, [item]);

  useEffect(() => {
    if (!item) {
      setEditing(false);
      setComposing(false);
      setMessageDraft("");
      setMessageError("");
    }
  }, [item]);

  async function submitComment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await comments.submit();
  }

  async function removeComment(commentId: number) {
    const result = await comments.remove(commentId);
    if (result && !result.ok) comments.setError(result.error);
  }

  async function saveEdit(values: EditValues) {
    if (!item) return;
    await onSave(item, values);
    setEditing(false);
  }

  // A private message goes straight to the reporter; only the two of them can
  // read it, so it never shows up in the public comments.
  async function sendPrivateMessage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!item) return;
    const text = messageDraft.trim();
    if (!text) return;
    setMessageSending(true);
    setMessageError("");
    try {
      await onMessage(item, text);
      setMessageDraft("");
      setComposing(false);
    } catch (error) {
      setMessageError((error as Error).message);
    } finally {
      setMessageSending(false);
    }
  }

  return (
    <>
      <dialog
        ref={dialogRef}
        onClose={onClose}
        onPointerDown={(event) => {
          backdropDown.current = event.target === event.currentTarget;
        }}
        onClick={(event) => {
          if (event.target === event.currentTarget && backdropDown.current) onClose();
          backdropDown.current = false;
        }}
        className="w-full max-w-[630px] rounded-xl border border-[#e2dcc8] p-0 shadow-2xl backdrop:bg-slate-900/50"
        style={{ background: "#fbf8ee" }}
      >
        {item && (
          <div className="max-h-[88vh] overflow-y-auto px-5 py-4">
            <div className="flex items-center gap-2">
              <span
                className={
                  "shrink-0 rounded px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.08em] text-white " +
                  (item.kind === "lost" ? "bg-[#b07a1f]" : "bg-[#2f5a35]")
                }
              >
                {item.kind}
              </span>
              {item.status === "returned" && (
                <span className="shrink-0 rounded bg-[#3f7a4c] px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.08em] text-white">
                  returned
                </span>
              )}
              <span className="font-mono text-[11px] text-[#8a8770]">#{item.id}</span>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close report"
                className="ml-auto rounded px-1.5 text-lg leading-none text-[#8a8770] hover:text-[#2c2c24]"
              >
                ✕
              </button>
            </div>

            <h2 className="mt-2 font-serif text-[21px] font-bold leading-tight text-[#2c2c24]">
              {item.title}
            </h2>

            {item.image_url && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={item.image_url}
                alt={`Photo attached to #${item.id}`}
                className="mt-3 max-h-[320px] w-full rounded-lg border border-[#ddd8c4] object-cover"
              />
            )}

            {item.description && (
              <p className="mt-3 whitespace-pre-line font-serif text-[14.5px] leading-[1.5] text-[#2e2e26]">
                {item.description}
              </p>
            )}

            <div className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3">
              <div>
                <p className={LABEL}>Category</p>
                <p className="mt-0.5 font-serif text-[14px] text-[#2e2e26]">{item.category}</p>
              </div>
              <div>
                <p className={LABEL}>Location</p>
                <p className="mt-0.5 font-serif text-[14px] text-[#2e2e26]">{item.location || "—"}</p>
              </div>
              <div>
                <p className={LABEL}>Date</p>
                <p className="mt-0.5 font-serif text-[14px] text-[#2e2e26]">{item.date_iso}</p>
              </div>
              <div>
                <p className={LABEL}>Status</p>
                <p className="mt-0.5 font-serif text-[14px] text-[#2e2e26]">{item.status}</p>
              </div>
            </div>

            {(item.mine || item.kind !== "lost" || (signedIn && !item.mine)) && (
              <div className="mt-4 flex flex-wrap gap-2 border-y border-[#eee8d6] py-3">
                {item.mine && (
                  <button
                    type="button"
                    onClick={() => setEditing(true)}
                    className={ACTION_QUIET}
                  >
                    Update
                  </button>
                )}
                {item.mine && item.status !== "returned" && (
                  <button
                    type="button"
                    onClick={() => onStatus(item, "returned")}
                    className={ACTION_QUIET}
                  >
                    Mark returned
                  </button>
                )}
                {item.mine && (
                  <button
                    type="button"
                    onClick={() => onDelete(item)}
                    className={ACTION_DANGER}
                  >
                    Delete
                  </button>
                )}
                {!item.mine && item.kind !== "lost" && (
                  <button
                    type="button"
                    onClick={() => onClaim(item)}
                    className={ACTION_PRIMARY}
                    style={{ background: "#7d5a52" }}
                  >
                    I think this is mine
                  </button>
                )}
                {!item.mine && signedIn && (
                  <button
                    type="button"
                    onClick={() => setComposing((open) => !open)}
                    aria-expanded={composing}
                    className={ACTION_QUIET}
                  >
                    Message reporter
                  </button>
                )}
              </div>
            )}

            {!item.mine && signedIn && composing && (
              <form
                onSubmit={sendPrivateMessage}
                className="mt-3 rounded-lg border border-[#e7e1cf] bg-white px-3 py-2.5"
              >
                <p className={LABEL}>Private message to {item.reporter || "the reporter"}</p>
                <p className="mt-1 font-serif text-[11.5px] leading-snug text-[#8a8770]">
                  Only the two of you can read this — it stays out of the public comments.
                </p>
                <textarea
                  value={messageDraft}
                  onChange={(event) => setMessageDraft(event.target.value)}
                  rows={3}
                  placeholder="Write a private message…"
                  aria-label={`Private message to ${item.reporter || "the reporter"}`}
                  className="mt-2 w-full rounded-lg border border-[#ddd8c4] bg-[#fdfbf1] px-3 py-2 font-serif text-[13.5px] text-[#2e2e26] placeholder:text-[#a29e8a] focus:border-[#b7ab8c] focus:outline-none"
                />
                {messageError && (
                  <p className="mt-1.5 text-[11.5px] text-[#a32a25]">{messageError}</p>
                )}
                <div className="mt-2 flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setComposing(false);
                      setMessageError("");
                    }}
                    className={ACTION_QUIET}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={messageSending || !messageDraft.trim()}
                    className={`${ACTION_PRIMARY} disabled:opacity-50`}
                    style={{ background: "#7d5a52" }}
                  >
                    {messageSending ? "Sending…" : "Send privately"}
                  </button>
                </div>
              </form>
            )}

            <p className={`mt-4 ${LABEL}`}>Posted by</p>
            <div className="mt-1 flex items-center gap-2.5 rounded-lg border border-[#e7e1cf] bg-white px-3 py-2">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#d9cbb4] text-[11px] font-bold text-[#5b4a33]">
                {initials(item.reporter || "?")}
              </span>
              <p className="min-w-0 truncate text-[13px] font-semibold text-[#2c2c24]">
                {item.reporter || "unknown"}
              </p>
            </div>

            <div className="mt-5">
              <p className="text-[13px] font-bold text-[#2c2c24]">
                Comments{" "}
                <span className="ml-0.5 text-[11px] font-normal text-[#8a8770]">
                  {comments.count}
                </span>
              </p>

              {comments.loading ? (
                <p className="mt-2 font-serif text-[13px] text-[#8a8770]">Loading comments…</p>
              ) : comments.count === 0 ? (
                <p className="mt-2 font-serif text-[13px] text-[#6d6b59]">
                  No comments yet — ask the poster a question below.
                </p>
              ) : (
                <ul className="mt-2 space-y-2">
                  {comments.comments.map((comment) => (
                    <li
                      key={comment.id}
                      className="rounded-lg border border-[#e7e1cf] bg-white px-3 py-2"
                    >
                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <span className="text-[12px] font-semibold text-[#2c2c24]">
                          {comment.author}
                        </span>
                        <span className="text-[10.5px] text-[#a29e8a]">
                          {new Date(comment.createdAt).toLocaleString()}
                        </span>
                      </div>
                      <p className="mt-1 whitespace-pre-line font-serif text-[13.5px] leading-snug text-[#2e2e26]">
                        {comment.body}
                      </p>
                      {comment.canDelete && (
                        <div className="mt-1.5 flex justify-end">
                          <button
                            type="button"
                            onClick={() => void removeComment(comment.id)}
                            className="rounded border border-[#e5b8b2] px-1.5 py-0.5 text-[10.5px] font-medium text-[#a32a25] hover:bg-[#fbe9e5]"
                          >
                            Delete
                          </button>
                        </div>
                      )}
                    </li>
                  ))}
                </ul>
              )}

              <form onSubmit={submitComment} className="mt-3">
                {signedIn ? (
                  <>
                    <textarea
                      value={comments.draft}
                      onChange={(event) => comments.setDraft(event.target.value)}
                      rows={3}
                      placeholder={`Comment as ${userName || "you"}…`}
                      className="w-full rounded-lg border border-[#ddd8c4] bg-white px-3 py-2 font-serif text-[13.5px] text-[#2e2e26] placeholder:text-[#a29e8a] focus:border-[#b7ab8c] focus:outline-none"
                    />
                    {comments.error && (
                      <p className="mt-1.5 text-[11.5px] text-[#a32a25]">{comments.error}</p>
                    )}
                    <button
                      type="submit"
                      disabled={comments.posting || !comments.draft.trim()}
                      className="mt-2 rounded-md px-3.5 py-1.5 text-[12px] font-semibold text-white disabled:opacity-50"
                      style={{ background: "#7d5a52" }}
                    >
                      {comments.posting ? "Posting…" : "Post comment"}
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={onSignIn}
                    className="rounded-md px-3.5 py-1.5 text-[12px] font-semibold text-white"
                    style={{ background: "#7d5a52" }}
                  >
                    Sign in to comment
                  </button>
                )}
              </form>
            </div>
          </div>
        )}
      </dialog>

      <EditItemDialog
        open={editing}
        item={item}
        onClose={() => setEditing(false)}
        onSubmit={saveEdit}
      />
    </>
  );
}
