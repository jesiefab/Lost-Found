"use client";

import { useEffect, useRef } from "react";
import type { Notification } from "@/lib/notifications";

type Props = {
  open: boolean;
  onClose: () => void;
  notes: Notification[];
  onMarkAllRead: () => void;
  onOpenNote: (id: string) => void;
  onViewAll: () => void;
};

function RowIcon({ kind }: { kind: Notification["kind"] }) {
  const stroke = { fill: "none", stroke: "currentColor", strokeWidth: 1.7 } as const;
  switch (kind) {
    case "match":
      return (
        <svg viewBox="0 0 24 24" aria-hidden="true" className="h-5 w-5" {...stroke}>
          <circle cx="10" cy="10" r="6" />
          <path d="m14.5 14.5 4.5 4.5" strokeLinecap="round" />
          <path d="m7.5 10 1.8 1.8 3.4-3.6" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case "message":
      return (
        <svg viewBox="0 0 24 24" aria-hidden="true" className="h-5 w-5" {...stroke}>
          <path
            d="M20 12a7.5 7.5 0 0 1-7.5 7.5H8L4 21l1-4.4A7.5 7.5 0 1 1 20 12Z"
            strokeLinejoin="round"
          />
          <path d="M9 11.5h.01M12.5 11.5h.01M16 11.5h.01" strokeLinecap="round" />
        </svg>
      );
    case "claim":
      return (
        <svg viewBox="0 0 24 24" aria-hidden="true" className="h-5 w-5" {...stroke}>
          <circle cx="12" cy="12" r="8.5" />
          <path d="m8.5 12 2.6 2.6 4.4-5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case "returned":
      return (
        <svg viewBox="0 0 24 24" aria-hidden="true" className="h-5 w-5" {...stroke}>
          <path d="M4 8.5 12 4l8 4.5v7L12 20l-8-4.5v-7Z" strokeLinejoin="round" />
          <path d="m4 8.5 8 4.5 8-4.5M12 13v7" strokeLinejoin="round" />
        </svg>
      );
    case "update":
      return (
        <svg viewBox="0 0 24 24" aria-hidden="true" className="h-5 w-5" {...stroke}>
          <circle cx="12" cy="12" r="8.5" />
          <path d="M12 10.5v5.5M12 7.6h.01" strokeLinecap="round" />
        </svg>
      );
  }
}

export default function NotificationsMenu({
  open,
  onClose,
  notes,
  onMarkAllRead,
  onOpenNote,
  onViewAll,
}: Props) {
  const card = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: MouseEvent) => {
      const target = event.target as Element | null;
      if (card.current?.contains(target as Node)) return;
      // The bell itself toggles the menu, so a press on it must not be treated
      // as an outside click: close-then-reopen left it impossible to dismiss.
      if (target instanceof Element && target.closest("[data-notifications-trigger]")) return;
      onClose();
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open, onClose]);

  if (!open) return null;

  const unread = notes.filter((note) => note.unread).length;

  return (
    <div
      ref={card}
      role="dialog"
      aria-label="Notifications"
      className="absolute right-0 top-[calc(100%+0.6rem)] z-50 w-[21.5rem] max-w-[calc(100vw-1.5rem)] rounded-xl border border-black/10 bg-[#fdf7f3] p-2.5 shadow-[0_16px_40px_rgba(0,0,0,0.28)]"
    >
      <div className="flex items-center gap-2 px-1.5 pb-2">
        <span className="text-[#8d1f1f]" aria-hidden="true">
          <svg viewBox="0 0 24 24" className="h-4 w-4" fill="currentColor">
            <path d="M12 2.6a1.3 1.3 0 0 1 1.3 1.3v.7a6.6 6.6 0 0 1 5.3 6.5v4.3l1.6 2.2a1 1 0 0 1-.8 1.6H4.6a1 1 0 0 1-.8-1.6l1.6-2.2v-4.3a6.6 6.6 0 0 1 5.3-6.5v-.7A1.3 1.3 0 0 1 12 2.6Z" />
            <path d="M9.7 19.7a2.4 2.4 0 0 0 4.6 0Z" />
          </svg>
        </span>
        <h2 className="text-[14.5px] font-bold text-[#4a0f0f]">Notifications</h2>
        <button
          type="button"
          onClick={onMarkAllRead}
          disabled={unread === 0}
          className="ml-auto text-[11.5px] font-medium text-[#8d1f1f] transition hover:underline disabled:opacity-50"
        >
          Mark all as read
        </button>
      </div>

      <ul className="max-h-[19rem] space-y-1 overflow-y-auto">
        {notes.length === 0 && (
          <li className="px-2 py-6 text-center text-[12px] text-slate-500">
            No notifications yet.
          </li>
        )}
        {notes.map((note) => (
          <li key={note.id}>
            <button
              type="button"
              onClick={() => onOpenNote(note.id)}
              className={
                "flex w-full items-center gap-2.5 rounded-lg px-2 py-2 text-left transition " +
                (note.unread ? "bg-[#fbe4e6] hover:bg-[#f8dadd]" : "bg-white/70 hover:bg-white")
              }
            >
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#6b1414]/25 bg-white text-[#6b1414]">
                <RowIcon kind={note.kind} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[12.5px] font-semibold text-[#2f0a0a]">
                  {note.title}
                </span>
                <span className="mt-0.5 block truncate text-[11.5px] text-slate-600">
                  {note.body}
                </span>
              </span>
              <span className="flex shrink-0 flex-col items-end gap-1">
                <span className="text-[10.5px] text-slate-500">{note.time}</span>
                {note.unread && (
                  <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-[#c0162a]" />
                )}
              </span>
            </button>
          </li>
        ))}
      </ul>

      <button
        type="button"
        onClick={onViewAll}
        className="mt-2 w-full rounded-lg bg-[#f7d3d6] px-3 py-2 text-[12.5px] font-semibold text-[#6b1414] transition hover:bg-[#f3c4c8]"
      >
        View all notifications ›
      </button>
    </div>
  );
}
