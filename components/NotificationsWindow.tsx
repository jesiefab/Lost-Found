"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import LoadingSpinner from "@/components/LoadingSpinner";
import { openItemWindow } from "@/lib/itemWindow";

type NotificationView = {
  id: number;
  type: string;
  itemId: number | null;
  actorName: string;
  message: string;
  read: boolean;
  createdAt: string;
};

type Filter = "all" | "unread" | "matches" | "messages" | "updates";

const FILTERS: { key: Filter; label: string }[] = [
  { key: "all", label: "All" },
  { key: "unread", label: "Unread" },
  { key: "matches", label: "Matches" },
  { key: "messages", label: "Messages" },
  { key: "updates", label: "Updates" },
];

/** Which notification types each chip keeps. "Matches" are claims on a find. */
const TYPE_FOR: Record<Exclude<Filter, "all" | "unread">, string> = {
  matches: "claim",
  messages: "message",
  updates: "comment",
};

async function postAuth(path: string) {
  const csrfRes = await fetch("/api/auth/csrf");
  const { csrfToken } = (await csrfRes.json()) as { csrfToken: string };
  const form = document.createElement("form");
  form.method = "POST";
  form.action = path;
  const input = document.createElement("input");
  input.type = "hidden";
  input.name = "csrfToken";
  input.value = csrfToken;
  form.appendChild(input);
  document.body.appendChild(form);
  form.submit();
}

function BellIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className="h-[17px] w-[17px]"
    >
      <path d="M12 3.5a5 5 0 0 0-5 5v3.2l-1.4 2.6a1 1 0 0 0 .9 1.7h11a1 1 0 0 0 .9-1.7L17 11.7V8.5a5 5 0 0 0-5-5Z" />
      <path d="M10 19a2 2 0 0 0 4 0" />
    </svg>
  );
}

function CheckIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className="h-3 w-3"
    >
      <path d="m5 12.5 4.5 4.5L19 7" />
    </svg>
  );
}

export default function NotificationsWindow({
  onClose,
  onOpenMessages,
}: {
  onClose: () => void;
  onOpenMessages: () => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const router = useRouter();
  const pathname = usePathname() || "/";
  const [signedIn, setSignedIn] = useState(false);
  const [loading, setLoading] = useState(true);
  const [notifications, setNotifications] = useState<NotificationView[]>([]);
  const [unread, setUnread] = useState(0);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState<Filter>("all");

  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const sessionRes = await fetch("/api/auth/session");
      const sessionData = (await sessionRes.json()) as { user?: unknown } | null;
      const isSignedIn = Boolean(sessionData?.user);
      setSignedIn(isSignedIn);
      if (!isSignedIn) {
        setNotifications([]);
        setUnread(0);
        return;
      }

      const response = await fetch("/api/notifications");
      const data = (await response.json()) as {
        notifications?: NotificationView[];
        unread?: number;
        error?: string;
      };
      if (!response.ok) throw new Error(data.error ?? `HTTP ${response.status}`);
      setNotifications(data.notifications ?? []);
      setUnread(data.unread ?? 0);
    } catch (loadError) {
      setError((loadError as Error).message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const markRead = useCallback(async (id: number) => {
    try {
      const response = await fetch("/api/notifications", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id }),
      });
      if (!response.ok) return;
      setNotifications((previous) =>
        previous.map((entry) => (entry.id === id ? { ...entry, read: true } : entry)),
      );
      setUnread((previous) => Math.max(0, previous - 1));
    } catch {
      // the row stays unread and the next load retries
    }
  }, []);

  const markAllRead = useCallback(async () => {
    try {
      const response = await fetch("/api/notifications", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ all: true }),
      });
      if (!response.ok) return;
      setNotifications((previous) => previous.map((entry) => ({ ...entry, read: true })));
      setUnread(0);
    } catch {
      // nothing changes on screen
    }
  }, []);

  async function open(notification: NotificationView) {
    if (!notification.read) await markRead(notification.id);
    if (dialogRef.current?.open) dialogRef.current.close();
    onClose();
    if (notification.type === "message" || notification.itemId === null) {
      onOpenMessages();
      return;
    }
    // A comment or a claim points at a report: open its card as a window over
    // the board instead of leaving the board for the item detail page.
    openItemWindow(notification.itemId);
    if (pathname !== "/") router.push("/");
  }

  const shown = notifications.filter((notification) => {
    if (filter === "all") return true;
    if (filter === "unread") return !notification.read;
    return notification.type === TYPE_FOR[filter];
  });

  return (
    <dialog
      ref={dialogRef}
      onClose={onClose}
      aria-labelledby="notifications-window-title"
      className="mx-auto mb-auto mt-[6vh] w-full max-w-[620px] overflow-hidden rounded-xl border border-[#e2dcc8] p-0 shadow-[0_28px_70px_rgba(10,14,8,0.45)] backdrop:bg-slate-900/25"
      style={{ background: "#fbf8ee" }}
    >
      <div className="flex flex-wrap items-center gap-2 px-5 pb-3 pt-4">
        <span className="text-[#a32a25]">
          <BellIcon />
        </span>
        <h1
          id="notifications-window-title"
          className="font-serif text-[19px] font-bold leading-none text-[#2c2c24]"
        >
          Notifications
        </h1>
        <div className="ml-auto flex items-center gap-2">
          <button
            type="button"
            onClick={() => void markAllRead()}
            disabled={unread === 0}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#ddd8c4] bg-white px-3 py-1 text-[11.5px] font-semibold text-[#3c3c32] transition hover:bg-[#fdf6ec] disabled:cursor-default disabled:opacity-55"
          >
            <CheckIcon />
            Mark all as read
          </button>
          <button
            type="button"
            onClick={() => {
              if (dialogRef.current?.open) dialogRef.current.close();
              onClose();
            }}
            aria-label="Close notifications"
            className="rounded px-1.5 text-[15px] leading-none text-[#8a8770] hover:text-[#2c2c24]"
          >
            ✕
          </button>
        </div>
      </div>

      <div className="flex flex-wrap gap-1.5 px-5 pb-3">
        {FILTERS.map((chip) => {
          const active = chip.key === filter;
          return (
            <button
              key={chip.key}
              type="button"
              onClick={() => setFilter(chip.key)}
              aria-pressed={active}
              className={`rounded-full px-3.5 py-1 text-[11.5px] font-semibold transition ${
                active
                  ? "text-white"
                  : "border border-[#e7e1cf] bg-[#fdf6ec] text-[#6d6b59] hover:bg-[#f7efdf]"
              }`}
              style={active ? { background: "#8c1523" } : undefined}
            >
              {chip.label}
            </button>
          );
        })}
      </div>

      <div className="max-h-[58vh] min-h-[150px] overflow-y-auto border-t border-[#f0ead8] px-4 py-3">
        {loading ? (
          <div className="flex min-h-[120px] flex-col items-center justify-center gap-2">
            <LoadingSpinner />
            <p className="font-serif text-[12px] text-[#8a8770]">Loading notifications…</p>
          </div>
        ) : !signedIn ? (
          <div className="flex min-h-[120px] flex-col items-center justify-center gap-3 px-6 text-center">
            <p className="max-w-[340px] font-serif text-[12.5px] leading-relaxed text-[#6d6b59]">
              Sign in with a @g.msuiit.edu.ph Google account to see your notifications.
            </p>
            <button
              type="button"
              onClick={() => void postAuth("/api/auth/signin/google")}
              className="rounded-md px-3.5 py-1.5 text-[12px] font-semibold text-white"
              style={{ background: "#7d5a52" }}
            >
              Sign in with Google
            </button>
          </div>
        ) : error ? (
          <p className="rounded-lg border border-[#e5b8b2] bg-[#fdf5ee] px-3 py-2.5 text-[12.5px] text-[#a32a25]">
            {error}
          </p>
        ) : shown.length === 0 ? (
          <p className="py-10 text-center font-serif text-[12.5px] text-[#8a8770]">
            Nothing under {filter} yet.
          </p>
        ) : (
          <ul className="space-y-1.5">
            {shown.map((notification) => (
              <li key={notification.id}>
                <button
                  type="button"
                  onClick={() => void open(notification)}
                  className={`flex w-full items-start gap-2.5 rounded-lg border px-3 py-2 text-left transition hover:border-[#ddd8c4] ${
                    notification.read
                      ? "border-[#eee8d6] bg-white"
                      : "border-[#e7ded0] bg-[#fdf6ec]"
                  }`}
                >
                  {!notification.read && (
                    <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#a32a25]" />
                  )}
                  <span className="min-w-0 flex-1">
                    <span
                      className={`block text-[12.5px] leading-snug ${
                        notification.read
                          ? "font-serif text-[#6d6b59]"
                          : "font-medium text-[#2c2c24]"
                      }`}
                    >
                      {notification.message}
                    </span>
                    <span className="mt-0.5 block text-[10.5px] text-[#a29e8a]">
                      {new Date(notification.createdAt).toLocaleString()}
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </dialog>
  );
}
