"use client";

import { useEffect, useState } from "react";
import {
  NOTIFICATION_TABS,
  inNotificationTab,
  notificationCounts,
  type Notification,
  type NotificationTabId,
} from "@/lib/notifications";

function NoteIcon({ kind }: { kind: Notification["kind"] }) {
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
          <path d="M12 3.5 19 6v5.5c0 4.2-2.9 7.6-7 9-4.1-1.4-7-4.8-7-9V6l7-2.5Z" strokeLinejoin="round" />
          <path d="m9 11.8 2.2 2.2 4-4.3" strokeLinecap="round" strokeLinejoin="round" />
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

type Props = {
  open: boolean;
  onClose: () => void;
  notes: Notification[];
  onMarkAllRead: () => void;
  onOpenNote: (id: string) => void;
};

export default function NotificationsPanel({
  open,
  onClose,
  notes,
  onMarkAllRead,
  onOpenNote,
}: Props) {
  const [tab, setTab] = useState<NotificationTabId>("all");

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const unread = notes.filter((note) => note.unread).length;
  const counts = notificationCounts(notes);
  const visible = notes.filter((note) => inNotificationTab(note, tab));
  const days: Notification["day"][] = ["Today", "Yesterday", "Earlier"];

  return (
    <div
      className="fixed inset-0 z-50 overflow-y-auto bg-black/30 px-3 py-6 backdrop-blur-[1px] sm:px-6 sm:py-10"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Notifications"
        className="mx-auto w-full max-w-4xl overflow-hidden rounded-2xl border border-black/10 bg-[#fdf8f1] shadow-[0_24px_60px_rgba(0,0,0,0.35)]"
      >
        <div className="flex flex-wrap items-center gap-3 px-5 pt-5 sm:px-7">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[#6b1414]">
            <svg viewBox="0 0 24 24" aria-hidden="true" className="h-8 w-8" fill="currentColor">
              <path d="M12 2.6a1.3 1.3 0 0 1 1.3 1.3v.7a6.6 6.6 0 0 1 5.3 6.5v4.3l1.6 2.2a1 1 0 0 1-.8 1.6H4.6a1 1 0 0 1-.8-1.6l1.6-2.2v-4.3a6.6 6.6 0 0 1 5.3-6.5v-.7A1.3 1.3 0 0 1 12 2.6Z" />
              <path d="M9.7 19.7a2.4 2.4 0 0 0 4.6 0Z" />
            </svg>
          </span>
          <h2 className="text-[26px] font-bold leading-tight tracking-tight text-[#4a0f0f] sm:text-[28px]">
            Notifications
          </h2>
          <div className="ml-auto flex items-center gap-2">
            <button
              type="button"
              onClick={onMarkAllRead}
              disabled={unread === 0}
              className="inline-flex items-center gap-2 rounded-full bg-[#f3e6dc] px-4 py-2 text-[13.5px] font-semibold text-[#4a0f0f] transition hover:bg-[#eddccf] disabled:opacity-60"
            >
              <svg
                viewBox="0 0 24 24"
                aria-hidden="true"
                className="h-4 w-4"
                fill="none"
                stroke="currentColor"
                strokeWidth={2.4}
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="m4 12.5 5.5 5.5L20 6.5" />
              </svg>
              Mark all as read
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close notifications"
              className="rounded-full p-2 text-[#6b1414] transition hover:bg-black/[0.06]"
            >
              <svg
                viewBox="0 0 24 24"
                aria-hidden="true"
                className="h-4 w-4"
                fill="none"
                stroke="currentColor"
                strokeWidth={2.2}
                strokeLinecap="round"
              >
                <path d="m6 6 12 12M18 6 6 18" />
              </svg>
            </button>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-2 px-5 sm:px-7" role="tablist">
          {NOTIFICATION_TABS.map((entry) => {
            const active = entry.id === tab;
            const count = counts[entry.id] ?? 0;
            return (
              <button
                key={entry.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setTab(entry.id)}
                className={
                  "inline-flex items-center gap-2 rounded-full px-4 py-2 text-[13.5px] font-semibold transition " +
                  (active
                    ? "bg-[#5d1414] text-white"
                    : "bg-[#f4e9df] text-[#4a0f0f] hover:bg-[#efdfd2]")
                }
              >
                {entry.label}
                {count > 0 && (
                  <span
                    className={
                      "min-w-[1.15rem] rounded-full px-1.5 text-[11.5px] font-bold leading-[1.15rem] " +
                      (active ? "bg-[#fdf8f1] text-[#5d1414]" : "bg-[#e0c6b4] text-[#4a0f0f]")
                    }
                  >
                    {count}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <div className="mt-5 px-3 pb-4 sm:px-4">
          {visible.length === 0 ? (
            <p className="px-4 py-10 text-center text-[13.5px] text-slate-500">
              Nothing under {NOTIFICATION_TABS.find((entry) => entry.id === tab)?.label.toLowerCase()} yet.
            </p>
          ) : (
            days.map((day) => {
              const rows = visible.filter((note) => note.day === day);
              if (rows.length === 0) return null;
              return (
                <section key={day} className="mb-2">
                  <h3 className="px-3 py-1.5 text-[14px] font-semibold text-[#3b0d0d]">{day}</h3>
                  <ul className="divide-y divide-black/[0.07]">
                    {rows.map((note) => (
                      <li key={note.id}>
                        <button
                          type="button"
                          onClick={() => onOpenNote(note.id)}
                          className={
                            "flex w-full items-center gap-3 rounded-lg px-3 py-3 text-left transition " +
                            (note.unread ? "bg-[#fbeaec] hover:bg-[#f9e2e5]" : "hover:bg-black/[0.03]")
                          }
                        >
                          <span
                            aria-hidden="true"
                            className={
                              "h-2 w-2 shrink-0 rounded-full " +
                              (note.unread ? "bg-[#c0162a]" : "bg-transparent")
                            }
                          />
                          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#f6e6e4] text-[#8d1f1f]">
                            <NoteIcon kind={note.kind} />
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-[14.5px] font-semibold text-[#2f0a0a]">
                              {note.title}
                            </span>
                            <span className="mt-0.5 block text-[13px] text-slate-600">
                              {note.body}
                            </span>
                          </span>
                          <span className="shrink-0 whitespace-nowrap text-[12.5px] text-slate-500">
                            {note.day === "Today" ? note.time : `${note.day}, ${note.time}`}
                          </span>
                          <svg
                            viewBox="0 0 24 24"
                            aria-hidden="true"
                            className="h-4 w-4 shrink-0 text-slate-500"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth={2.2}
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          >
                            <path d="m9.5 6 6 6-6 6" />
                          </svg>
                        </button>
                      </li>
                    ))}
                  </ul>
                </section>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
