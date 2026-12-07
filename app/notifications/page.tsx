"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

type NotificationView = {
  id: number;
  type: string;
  itemId: number | null;
  actorName: string;
  message: string;
  read: boolean;
  createdAt: string;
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

export default function NotificationsPage() {
  const [signedIn, setSignedIn] = useState(false);
  const [loading, setLoading] = useState(true);
  const [notifications, setNotifications] = useState<NotificationView[]>([]);
  const [unread, setUnread] = useState(0);
  const [error, setError] = useState("");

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

  return (
    <div className="min-h-full">
      <header className="sticky top-0 z-40 border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-3xl flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3">
          <h1 className="text-lg font-semibold tracking-tight">Notifications</h1>
          {unread > 0 && (
            <span className="rounded-full bg-red-600 px-2 py-0.5 text-[11px] font-semibold text-white">
              {unread} unread
            </span>
          )}
          <Link
            href="/"
            className="ml-auto rounded-md border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
          >
            Back to board
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-4 py-6" style={{ background: "linear-gradient(170deg,#39462b 0%,#45532f 55%,#3c482c 100%)" }}>
        {!signedIn && !loading ? (
          <div className="rounded-lg border border-dashed border-slate-300 px-4 py-8 text-center">
            <p className="text-sm text-slate-600">
              Sign in with a @g.msuiit.edu.ph Google account to see your notifications.
            </p>
            <button
              type="button"
              onClick={() => void postAuth("/api/auth/signin/google")}
              className="mt-3 rounded-md bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700"
            >
              Sign in with Google
            </button>
          </div>
        ) : loading ? (
          <p className="text-sm text-slate-500">Loading…</p>
        ) : error ? (
          <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-4 text-sm text-red-700">
            {error}
          </p>
        ) : (
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-sm font-semibold text-slate-700">
                {notifications.length}{" "}
                {notifications.length === 1 ? "notification" : "notifications"}
              </p>
              {unread > 0 && (
                <button
                  type="button"
                  onClick={() => void markAllRead()}
                  className="ml-auto rounded-md border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
                >
                  Mark all read
                </button>
              )}
            </div>

            {notifications.length === 0 ? (
              <p className="rounded-lg border border-dashed border-slate-300 px-3 py-6 text-sm text-slate-500">
                No notifications yet.
              </p>
            ) : (
              <ul className="space-y-1.5">
                {notifications.map((notification) => {
                  const href =
                    notification.type === "message" || notification.itemId === null
                      ? "/messages"
                      : `/items/${notification.itemId}`;
                  return (
                    <li key={notification.id}>
                      <Link
                        href={href}
                        onClick={() => {
                          if (!notification.read) void markRead(notification.id);
                        }}
                        className={`flex items-start gap-2 rounded-lg border px-3 py-2 text-sm transition hover:border-slate-300 hover:shadow-sm ${
                          notification.read
                            ? "border-slate-200 bg-white text-slate-600"
                            : "border-slate-300 bg-slate-50 font-medium text-slate-900"
                        }`}
                      >
                        {!notification.read && (
                          <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-red-600" />
                        )}
                        <span className="min-w-0 flex-1">
                          <span className="block">{notification.message}</span>
                          <span className="mt-0.5 block text-[11px] font-normal text-slate-400">
                            {new Date(notification.createdAt).toLocaleString()}
                          </span>
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
