"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import type { ItemStatus, PublicItem } from "@/lib/dsa/types";
import EditItemDialog, { type EditValues } from "./EditItemDialog";
import ImageLightbox from "./ImageLightbox";
import ReportImage from "./ReportImage";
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

const LABEL = "text-[10px] font-bold uppercase tracking-[0.12em] text-brick/80";
const ACTION = "rounded-md px-3 py-1.5 text-[12px] font-semibold transition";
const ACTION_QUIET = `${ACTION} border border-olive/20 bg-cream text-ink/80 hover:bg-paper`;
const ACTION_DANGER = `${ACTION} border border-brick/30 bg-red/5 text-brick hover:bg-red/10`;
const ACTION_PRIMARY = `${ACTION} bg-accent text-paper hover:brightness-110`;

/**
 * Same photo layout as the result cards: one photo fills the block, two sit
 * side by side, and more show two plus a "+N" tile that covers the third
 * photo. Every tile opens the viewer.
 */
function PhotoGallery({
  photos,
  itemId,
  onOpen,
}: {
  photos: string[];
  itemId: number;
  onOpen: (index: number) => void;
}) {
  if (photos.length === 0) return null;
  const tile = "h-full w-full rounded-none border-0 bg-[#e9e9e6]";
  const tileButton = "block h-full w-full cursor-zoom-in overflow-hidden";
  const frame =
    "mt-3 grid overflow-hidden rounded-lg border border-olive/20 bg-[#e9e9e6]";

  if (photos.length === 1) {
    return (
      <button
        type="button"
        onClick={() => onOpen(0)}
        aria-label={`Open the photo of #${itemId}`}
        className="mt-3 block w-full cursor-zoom-in overflow-hidden rounded-lg border border-olive/20"
      >
        <ReportImage
          src={photos[0]}
          alt={`Photo attached to #${itemId}`}
          boxClassName="aspect-video w-full"
          className="h-full w-full object-cover"
          loadingClassName=""
        />
      </button>
    );
  }

  if (photos.length === 2) {
    return (
      <div className={`${frame} aspect-video grid-cols-2 grid-rows-1 gap-1`}>
        {photos.map((src, index) => (
          <button
            key={`${index}-${src.slice(-24)}`}
            type="button"
            onClick={() => onOpen(index)}
            aria-label={`Open photo ${index + 1} of ${photos.length}`}
            className={tileButton}
          >
            <ReportImage
              src={src}
              alt={`Photo ${index + 1} of #${itemId}`}
              boxClassName={tile}
              className="h-full w-full object-cover"
              loadingClassName=""
            />
          </button>
        ))}
      </div>
    );
  }

  return (
    <div className={`${frame} aspect-[4/3] grid-cols-2 grid-rows-2 gap-1`}>
      {photos.slice(0, 2).map((src, index) => (
        <button
          key={`${index}-${src.slice(-24)}`}
          type="button"
          onClick={() => onOpen(index)}
          aria-label={`Open photo ${index + 1} of ${photos.length}`}
          className={tileButton}
        >
          <ReportImage
            src={src}
            alt={`Photo ${index + 1} of #${itemId}`}
            boxClassName={tile}
            className="h-full w-full object-cover"
            loadingClassName=""
          />
        </button>
      ))}
      <button
        type="button"
        onClick={() => onOpen(2)}
        aria-label={`Open photo 3 of ${photos.length}`}
        className={`${tileButton} relative col-span-2`}
      >
        <ReportImage
          src={photos[2]}
          alt={`Photo 3 of #${itemId}`}
          boxClassName={tile}
          className="h-full w-full object-cover"
          loadingClassName=""
        />
        {photos.length > 3 && (
          <span className="absolute inset-0 flex items-center justify-center bg-ink/70 font-serif text-4xl font-bold text-paper">
            +{photos.length - 3}
          </span>
        )}
      </button>
    </div>
  );
}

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
  /** Which photo the full-screen viewer shows, or null when it is closed. */
  const [viewing, setViewing] = useState<number | null>(null);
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

  // A different report always starts with the viewer closed.
  useEffect(() => setViewing(null), [item]);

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
        className="w-full max-w-[630px] rounded-xl border border-olive/20 bg-paper p-0 font-fredoka shadow-2xl backdrop:bg-olive-deep/50"
      >
        {item && (
          <div className="max-h-[88vh] overflow-y-auto px-5 py-4">
            <div className="flex items-center gap-2">
              <span
                className={
                  "shrink-0 rounded px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.08em] text-paper " +
                  (item.kind === "lost" ? "bg-red" : "bg-olive")
                }
              >
                {item.kind}
              </span>
              {item.status === "returned" && (
                <span className="shrink-0 rounded bg-olive-deep px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.08em] text-paper">
                  returned
                </span>
              )}
              <span className="font-mono text-[11px] text-ink/50">#{item.id}</span>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close report"
                className="ml-auto rounded px-1.5 text-lg leading-none text-ink/50 hover:text-ink"
              >
                ✕
              </button>
            </div>

            <h2 className="mt-2 font-fredoka text-[21px] font-bold leading-tight text-ink">
              {item.title}
            </h2>

            <PhotoGallery
              photos={item.image_urls ?? []}
              itemId={item.id}
              onOpen={setViewing}
            />

            {item.description && (
              <p className="mt-3 whitespace-pre-line font-fredoka text-[14.5px] leading-[1.5] text-ink">
                {item.description}
              </p>
            )}

            <div className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3">
              <div>
                <p className={LABEL}>Category</p>
                <p className="mt-0.5 font-fredoka text-[14px] text-ink">{item.category}</p>
              </div>
              <div>
                <p className={LABEL}>Location</p>
                <p className="mt-0.5 font-fredoka text-[14px] text-ink">{item.location || "—"}</p>
              </div>
              <div>
                <p className={LABEL}>Date</p>
                <p className="mt-0.5 font-fredoka text-[14px] text-ink">{item.date_iso}</p>
              </div>
              <div>
                <p className={LABEL}>Status</p>
                <p className="mt-0.5 font-fredoka text-[14px] text-ink">{item.status}</p>
              </div>
            </div>

            {(item.mine || item.kind !== "lost" || (signedIn && !item.mine)) && (
              <div className="mt-4 flex flex-wrap gap-2 border-y border-olive/10 py-3">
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
                {!item.mine && item.kind !== "lost" && item.status !== "returned" && (
                  <button
                    type="button"
                    onClick={() => onClaim(item)}
                    className={ACTION_PRIMARY}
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
                className="mt-3 rounded-lg border border-olive/15 bg-paper px-3 py-2.5"
              >
                <p className={LABEL}>Private message to {item.reporter || "the reporter"}</p>
                <p className="mt-1 font-fredoka text-[11.5px] leading-snug text-ink/50">
                  Only the two of you can read this — it stays out of the public comments.
                </p>
                <textarea
                  value={messageDraft}
                  onChange={(event) => setMessageDraft(event.target.value)}
                  rows={3}
                  placeholder="Write a private message…"
                  aria-label={`Private message to ${item.reporter || "the reporter"}`}
                  className="mt-2 w-full rounded-lg border border-olive/20 bg-cream px-3 py-2 font-fredoka text-[13.5px] text-ink placeholder:text-ink/40 focus:border-olive/40 focus:outline-none"
                />
                {messageError && (
                  <p className="mt-1.5 text-[11.5px] text-brick">{messageError}</p>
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
                  >
                    {messageSending ? "Sending…" : "Send privately"}
                  </button>
                </div>
              </form>
            )}

            <p className={`mt-4 ${LABEL}`}>Posted by</p>
            <div className="mt-1 flex items-center gap-2.5 rounded-lg border border-olive/15 bg-paper px-3 py-2">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-olive/20 text-[11px] font-bold text-olive">
                {initials(item.reporter || "?")}
              </span>
              <p className="min-w-0 truncate text-[13px] font-semibold text-ink">
                {item.reporter || "unknown"}
              </p>
            </div>

            <div className="mt-5">
              <p className="text-[13px] font-bold text-ink">
                Comments{" "}
                <span className="ml-0.5 text-[11px] font-normal text-ink/50">
                  {comments.count}
                </span>
              </p>

              {comments.loading ? (
                <p className="mt-2 font-fredoka text-[13px] text-ink/50">Loading comments…</p>
              ) : comments.count === 0 ? (
                <p className="mt-2 font-fredoka text-[13px] text-ink/60">
                  No comments yet — ask the poster a question below.
                </p>
              ) : (
                <ul className="mt-2 space-y-2">
                  {comments.comments.map((comment) => (
                    <li
                      key={comment.id}
                      className="rounded-lg border border-olive/15 bg-paper px-3 py-2"
                    >
                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <span className="text-[12px] font-semibold text-ink">
                          {comment.author}
                        </span>
                        <span className="text-[10.5px] text-ink/40">
                          {new Date(comment.createdAt).toLocaleString()}
                        </span>
                      </div>
                      <p className="mt-1 whitespace-pre-line font-fredoka text-[13.5px] leading-snug text-ink">
                        {comment.body}
                      </p>
                      {comment.canDelete && (
                        <div className="mt-1.5 flex justify-end">
                          <button
                            type="button"
                            onClick={() => void removeComment(comment.id)}
                            className="rounded border border-brick/30 px-1.5 py-0.5 text-[10.5px] font-medium text-brick hover:bg-red/10"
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
                      className="w-full rounded-lg border border-olive/20 bg-paper px-3 py-2 font-fredoka text-[13.5px] text-ink placeholder:text-ink/40 focus:border-olive/40 focus:outline-none"
                    />
                    {comments.error && (
                      <p className="mt-1.5 text-[11.5px] text-brick">{comments.error}</p>
                    )}
                    <button
                      type="submit"
                      disabled={comments.posting || !comments.draft.trim()}
                      className="mt-2 rounded-md bg-accent px-3.5 py-1.5 text-[12px] font-semibold text-paper hover:brightness-110 disabled:opacity-50"
                    >
                      {comments.posting ? "Posting…" : "Post comment"}
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={onSignIn}
                    className="rounded-md bg-accent px-3.5 py-1.5 text-[12px] font-semibold text-paper hover:brightness-110"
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

      <ImageLightbox
        images={item?.image_urls ?? []}
        index={viewing}
        onClose={() => setViewing(null)}
        onIndex={setViewing}
      />
    </>
  );
}
