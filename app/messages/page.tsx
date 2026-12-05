"use client";

import Link from "next/link";
import NotificationBell from "@/components/NotificationBell";
import MessagesButton from "@/components/MessagesButton";
import { useCallback, useEffect, useRef, useState } from "react";
import type { Conversation, Message } from "@/lib/dsa/types";

type Toast = { message: string; kind: "info" | "error" };

async function api(path: string, options: RequestInit = {}): Promise<unknown> {
  const response = await fetch(path, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(options.headers as Record<string, string> | undefined),
    },
  });
  let body: Record<string, unknown> = {};
  try {
    body = (await response.json()) as Record<string, unknown>;
  } catch {
    body = {};
  }
  if (!response.ok) {
    throw new Error(typeof body.error === "string" ? body.error : `HTTP ${response.status}`);
  }
  return body;
}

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

export default function MessagesPage() {
  const [signedIn, setSignedIn] = useState(false);
  const [checkingSession, setCheckingSession] = useState(true);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [loadingInbox, setLoadingInbox] = useState(true);
  const [activeToken, setActiveToken] = useState("");
  const [activeName, setActiveName] = useState("");
  const [thread, setThread] = useState<Message[]>([]);
  const [loadingThread, setLoadingThread] = useState(false);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [toast, setToast] = useState<Toast | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  const showToast = useCallback((message: string, kind: "info" | "error" = "info") => {
    setToast({ message, kind });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 4500);
    return () => clearTimeout(timer);
  }, [toast]);

  const loadInbox = useCallback(async () => {
    try {
      const data = (await api("/api/messages")) as { conversations?: Conversation[] };
      setConversations(data.conversations ?? []);
    } catch (error) {
      showToast((error as Error).message, "error");
    } finally {
      setLoadingInbox(false);
    }
  }, [showToast]);

  useEffect(() => {
    fetch("/api/auth/session")
      .then((r) => r.json())
      .then((data: { user?: unknown } | null) => {
        setSignedIn(Boolean(data?.user));
      })
      .catch(() => setSignedIn(false))
      .finally(() => setCheckingSession(false));
  }, []);

  useEffect(() => {
    if (signedIn) void loadInbox();
  }, [signedIn, loadInbox]);

  /** Fetch one thread and refresh the inbox rows (open also marks it read). */
  const loadThread = useCallback(
    async (token: string) => {
      const data = (await api(`/api/messages/${encodeURIComponent(token)}`)) as {
        messages?: Message[];
        peer?: { name?: string };
      };
      setThread(data.messages ?? []);
      if (data.peer?.name) setActiveName(data.peer.name);
      void loadInbox();
    },
    [loadInbox],
  );

  const openThread = useCallback(
    async (token: string, name: string) => {
      setActiveToken(token);
      setActiveName(name);
      setThread([]);
      setLoadingThread(true);
      try {
        await loadThread(token);
      } catch (error) {
        showToast((error as Error).message, "error");
      } finally {
        setLoadingThread(false);
      }
    },
    [loadThread, showToast],
  );

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ block: "end" });
  }, [thread]);

  async function send() {
    const text = draft.trim();
    if (!text || !activeToken) return;
    setSending(true);
    try {
      await api("/api/messages", {
        method: "POST",
        body: JSON.stringify({ toToken: activeToken, toName: activeName, body: text }),
      });
      setDraft("");
      await loadThread(activeToken);
    } catch (error) {
      showToast((error as Error).message, "error");
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="min-h-full">
      <header className="sticky top-0 z-40 border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3">
          <Link href="/" className="text-lg font-semibold tracking-tight hover:underline">
            Lost &amp; Found
          </Link>
          <h1 className="text-sm font-medium text-slate-500">Messages</h1>
          <span className="ml-auto" />
          <MessagesButton signedIn={signedIn} />
          <NotificationBell signedIn={signedIn} />
          {signedIn ? (
            <button
              type="button"
              onClick={() => void postAuth("/api/auth/signout")}
              className="rounded-md border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
            >
              Sign out
            </button>
          ) : null}
          <Link
            href="/"
            className="rounded-md border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
          >
            Back to board
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 py-6">
        {checkingSession ? (
          <p className="text-sm text-slate-500">Loading…</p>
        ) : !signedIn ? (
          <div className="rounded-lg border border-dashed border-slate-300 px-4 py-8 text-center">
            <p className="text-sm text-slate-600">
              Sign in with a @g.msuiit.edu.ph Google account to send and read private messages.
            </p>
            <button
              type="button"
              onClick={() => void postAuth("/api/auth/signin/google")}
              className="mt-3 rounded-md bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700"
            >
              Sign in with Google
            </button>
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-[16rem_minmax(0,1fr)]">
            <aside className="min-w-0">
              <h2 className="panel-label mb-2">conversations</h2>
              {loadingInbox ? (
                <p className="text-sm text-slate-500">Loading…</p>
              ) : conversations.length === 0 ? (
                <p className="rounded-lg border border-dashed border-slate-300 px-3 py-4 text-sm text-slate-500">
                  No conversations yet. Open a report and use “Message reporter” to start one.
                </p>
              ) : (
                <ul className="space-y-1">
                  {conversations.map((conversation) => (
                    <li key={conversation.token}>
                      <button
                        type="button"
                        onClick={() => void openThread(conversation.token, conversation.name)}
                        className={`w-full rounded-md border px-2 py-1.5 text-left text-sm transition ${
                          conversation.token === activeToken
                            ? "border-slate-400 bg-slate-100"
                            : "border-slate-200 hover:bg-slate-50"
                        }`}
                      >
                        <span className="flex items-center justify-between gap-2">
                          <span className="truncate font-medium text-slate-800">
                            {conversation.name}
                          </span>
                          {conversation.unread > 0 && (
                            <span className="flex h-4 min-w-4 items-center justify-center rounded-full bg-blue-600 px-1 text-[10px] font-semibold text-white">
                              {conversation.unread > 9 ? "9+" : conversation.unread}
                            </span>
                          )}
                        </span>
                        <span className="mt-0.5 block truncate text-[11px] text-slate-500">
                          {conversation.preview}
                        </span>
                        <span className="mt-0.5 block text-[10px] text-slate-400">
                          {new Date(conversation.lastAt).toLocaleString()}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </aside>

            <section className="min-w-0 rounded-lg border border-slate-200 bg-white p-3 shadow-sm">
              {!activeToken ? (
                <p className="py-10 text-center text-sm text-slate-500">
                  Pick a conversation, or open a report and tap “Message reporter”.
                </p>
              ) : (
                <>
                  <div className="flex items-baseline justify-between gap-2 border-b border-slate-200 pb-2">
                    <h2 className="text-sm font-semibold text-slate-800">{activeName}</h2>
                    <span className="text-[11px] text-slate-400">private thread</span>
                  </div>

                  <div className="mt-2 max-h-[26rem] space-y-2 overflow-y-auto pr-1">
                    {loadingThread ? (
                      <p className="py-6 text-center text-sm text-slate-500">Loading thread…</p>
                    ) : thread.length === 0 ? (
                      <p className="py-6 text-center text-sm text-slate-500">
                        No messages yet. Say hello.
                      </p>
                    ) : (
                      thread.map((message) => {
                        const outgoing = message.fromToken !== activeToken;
                        return (
                          <div
                            key={message.id}
                            className={`flex ${outgoing ? "justify-end" : "justify-start"}`}
                          >
                            <div
                              className={`max-w-[85%] rounded-lg px-3 py-1.5 text-sm ${
                                outgoing
                                  ? "bg-slate-900 text-white"
                                  : "border border-slate-200 bg-slate-50 text-slate-800"
                              }`}
                            >
                              <p className="whitespace-pre-wrap">{message.body}</p>
                              <p
                                className={`mt-0.5 text-[10px] ${
                                  outgoing ? "text-slate-300" : "text-slate-400"
                                }`}
                              >
                                {new Date(message.createdAt).toLocaleString()}
                              </p>
                            </div>
                          </div>
                        );
                      })
                    )}
                    <div ref={bottomRef} />
                  </div>

                  <div className="mt-3 border-t border-slate-200 pt-3">
                    <textarea
                      value={draft}
                      onChange={(event) => setDraft(event.target.value)}
                      rows={2}
                      placeholder={`Message ${activeName}…`}
                      className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-slate-500 focus:outline-none"
                    />
                    <div className="mt-2 flex justify-end">
                      <button
                        type="button"
                        onClick={() => void send()}
                        disabled={sending || !draft.trim()}
                        className="rounded-md bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-700 disabled:opacity-50"
                      >
                        {sending ? "Sending…" : "Send"}
                      </button>
                    </div>
                  </div>
                </>
              )}
            </section>
          </div>
        )}
      </main>

      {toast && (
        <div
          className={
            "fixed bottom-4 left-1/2 z-50 max-w-xl -translate-x-1/2 rounded-lg px-4 py-2 text-sm shadow-lg " +
            (toast.kind === "error" ? "bg-red-600 text-white" : "bg-slate-900 text-white")
          }
        >
          {toast.message}
        </div>
      )}
    </div>
  );
}
