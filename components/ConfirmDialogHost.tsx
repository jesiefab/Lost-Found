"use client";

import { useEffect, useRef, useState } from "react";
import {
  getConfirmRequest,
  resolveConfirm,
  subscribeConfirmDialog,
  type ConfirmRequest,
} from "@/lib/confirmDialog";

const ACTION =
  "rounded-md px-3.5 py-1.5 text-[12px] font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-olive/30";
const ACTION_QUIET = `${ACTION} border border-olive/20 bg-cream text-ink/80 hover:bg-paper`;
const ACTION_DANGER = `${ACTION} bg-red text-paper hover:brightness-110`;
const ACTION_DEFAULT = `${ACTION} bg-accent text-paper hover:brightness-110`;

/**
 * The app's single verification window. It sits in the top layer above an open
 * report card, so it can ask about deleting a report, a comment, sample rows or
 * anything else that needs a yes/no check.
 */
export default function ConfirmDialogHost() {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const backdropDown = useRef(false);
  const [request, setRequest] = useState<ConfirmRequest | null>(getConfirmRequest);
  const requestRef = useRef(request);
  requestRef.current = request;

  useEffect(() => subscribeConfirmDialog(setRequest), []);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (request) {
      if (!dialog.open) dialog.showModal();
    } else if (dialog.open) {
      dialog.close();
    }
  }, [request]);

  function answer(confirmed: boolean) {
    const current = requestRef.current;
    if (!current) return;
    resolveConfirm(current.id, confirmed);
  }

  const tone = request?.tone ?? "danger";

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="confirm-dialog-title"
      onCancel={(event) => {
        // Escape cancels the action instead of leaving a stale request open.
        event.preventDefault();
        answer(false);
      }}
      onClose={() => {
        if (requestRef.current) answer(false);
      }}
      onPointerDown={(event) => {
        backdropDown.current = event.target === event.currentTarget;
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget && backdropDown.current) answer(false);
        backdropDown.current = false;
      }}
      className="w-full max-w-md rounded-xl border border-olive/20 bg-paper p-0 font-fredoka text-ink shadow-2xl backdrop:bg-olive-deep/50"
    >
      {request && (
        <div className="px-5 py-4">
          <div className="flex items-start gap-3">
            <span
              aria-hidden="true"
              className={
                "mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[15px] font-bold " +
                (tone === "danger" ? "bg-red/10 text-brick" : "bg-accent/10 text-accent")
              }
            >
              !
            </span>
            <div className="min-w-0">
              <p
                className={
                  "text-[10px] font-bold uppercase tracking-[0.12em] " +
                  (tone === "danger" ? "text-brick/80" : "text-olive/70")
                }
              >
                Please verify
              </p>
              <h2
                id="confirm-dialog-title"
                className="mt-0.5 text-[18px] font-bold leading-tight"
              >
                {request.title}
              </h2>
              {request.message && (
                <p className="mt-1.5 text-[13.5px] leading-snug text-ink/75">{request.message}</p>
              )}
              {request.detail && (
                <p className="mt-2 break-words rounded-md border border-olive/15 bg-cream px-3 py-2 text-[12.5px] leading-snug text-ink/75">
                  {request.detail}
                </p>
              )}
            </div>
          </div>

          <div className="mt-4 flex flex-wrap justify-end gap-2 border-t border-olive/10 pt-3">
            <button type="button" autoFocus onClick={() => answer(false)} className={ACTION_QUIET}>
              {request.cancelLabel ?? "Cancel"}
            </button>
            <button
              type="button"
              onClick={() => answer(true)}
              className={tone === "danger" ? ACTION_DANGER : ACTION_DEFAULT}
            >
              {request.confirmLabel ?? "Confirm"}
            </button>
          </div>
        </div>
      )}
    </dialog>
  );
}
