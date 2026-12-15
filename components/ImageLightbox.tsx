"use client";

import { useCallback, useEffect, useRef } from "react";

type Props = {
  /** Every photo of the report, in the order the reporter chose. */
  images: string[];
  /** The photo on screen, or null when the viewer is closed. */
  index: number | null;
  onClose: () => void;
  onIndex: (index: number) => void;
};

/**
 * Full-screen photo viewer: the photo takes all the room, a chevron on each
 * side walks through the report's photos, and the strip at the bottom jumps
 * straight to one. Escape and the backdrop close it.
 */
export default function ImageLightbox({ images, index, onClose, onIndex }: Props) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const open = index !== null && images.length > 0;

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open) {
      if (!dialog.open) dialog.showModal();
    } else if (dialog.open) {
      dialog.close();
    }
  }, [open]);

  const step = useCallback(
    (delta: number) => {
      if (index === null || images.length === 0) return;
      onIndex((index + delta + images.length) % images.length);
    },
    [images.length, index, onIndex],
  );

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "ArrowRight") step(1);
      else if (event.key === "ArrowLeft") step(-1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, step]);

  const shown = images[index ?? 0] ?? null;

  return (
    <dialog
      ref={dialogRef}
      onClose={onClose}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      className="h-screen max-h-none w-screen max-w-none bg-ink/95 p-0 backdrop:bg-ink/0"
    >
      {shown && index !== null && (
        <div className="flex h-full flex-col">
          <div className="flex items-center justify-between gap-2 px-4 py-3">
            <span className="font-mono text-[11px] uppercase tracking-wider text-paper/70">
              {index + 1} / {images.length}
            </span>
            <div className="flex items-center gap-2">
              <a
                href={shown}
                download={`report-photo-${index + 1}`}
                aria-label="Download photo"
                className="flex h-9 w-9 items-center justify-center rounded-full bg-paper/10 text-paper transition hover:bg-paper/20"
              >
                <span aria-hidden="true" className="text-base leading-none">
                  ⭳
                </span>
              </a>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close photo"
                className="flex h-9 w-9 items-center justify-center rounded-full bg-paper/10 text-paper transition hover:bg-paper/20"
              >
                <span aria-hidden="true" className="text-base leading-none">
                  ✕
                </span>
              </button>
            </div>
          </div>

          <div className="relative flex min-h-0 flex-1 items-center justify-center px-4">
            {images.length > 1 && (
              <button
                type="button"
                onClick={() => step(-1)}
                aria-label="Previous photo"
                className="absolute left-4 z-10 flex h-10 w-10 items-center justify-center rounded-full bg-paper/10 text-xl leading-none text-paper transition hover:bg-paper/20"
              >
                ‹
              </button>
            )}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={shown}
              alt={`Photo ${index + 1} of ${images.length}`}
              className="max-h-[78vh] w-auto max-w-full rounded object-contain"
            />
            {images.length > 1 && (
              <button
                type="button"
                onClick={() => step(1)}
                aria-label="Next photo"
                className="absolute right-4 z-10 flex h-10 w-10 items-center justify-center rounded-full bg-paper/10 text-xl leading-none text-paper transition hover:bg-paper/20"
              >
                ›
              </button>
            )}
          </div>

          {images.length > 1 && (
            <ul className="flex justify-center gap-2 overflow-x-auto px-4 pb-5 pt-3">
              {images.map((src, position) => (
                <li key={`${position}-${src.slice(-24)}`}>
                  <button
                    type="button"
                    onClick={() => onIndex(position)}
                    aria-label={`Show photo ${position + 1}`}
                    aria-current={position === index}
                    className={
                      "block h-14 w-14 overflow-hidden rounded border transition " +
                      (position === index
                        ? "border-paper opacity-100"
                        : "border-paper/30 opacity-40 hover:opacity-100")
                    }
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={src} alt="" className="h-full w-full object-cover" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </dialog>
  );
}
