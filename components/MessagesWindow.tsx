"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import LoadingSpinner from "@/components/LoadingSpinner";
import { openItemWindow } from "@/lib/itemWindow";
import type { Conversation, Message } from "@/lib/dsa/types";

type Toast = { message: string; kind: "info" | "error" };
type ReportRef = { id: number; title: string; imageUrl: string | null };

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

/** Fold newly seen reports into the id → report map the window shows. */
function mergeAbout(
  previous: Record<number, ReportRef>,
  items: ReportRef[],
): Record<number, ReportRef> {
  if (items.length === 0) return previous;
  const next = { ...previous };
  for (const item of items) next[item.id] = item;
  return next;
}

/** "About #509 · Heart ni Ethan", or just the id if that report is gone. */
function aboutLabel(itemId: number | null, reports: Record<number, ReportRef>): string | null {
  if (itemId === null) return null;
  const title = reports[itemId]?.title;
  return title ? `About #${itemId} · ${title}` : `About #${itemId}`;
}

function MailIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className="h-[15px] w-[15px]"
    >
      <rect x="3" y="5.5" width="18" height="13" rx="2" />
      <path d="m3.8 6.6 8.2 6 8.2-6" />
    </svg>
  );
}

function SendIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className="h-3.5 w-3.5"
    >
      <path d="M5 12h13" />
      <path d="m12.5 5.5 6.5 6.5-6.5 6.5" />
    </svg>
  );
}

/** The inbox window: floats over whatever page opened it, the board included. */
export default function MessagesWindow({
  onClose,
  onOpenReport,
}: {
  onClose: () => void;
  /** Lets the page or overlay unmount the inbox and open the report once. */
  onOpenReport?: (itemId: number) => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  // Set while closing for a report, so the close event does not navigate home.
  const skipCloseEvent = useRef(false);
  const [signedIn, setSignedIn] = useState(false);
  const [checkingSession, setCheckingSession] = useState(true);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [aboutReports, setAboutReports] = useState<Record<number, ReportRef>>({});
  const [loadingInbox, setLoadingInbox] = useState(true);
  const [search, setSearch] = useState("");
  const [activeToken, setActiveToken] = useState("");
  const [activeName, setActiveName] = useState("");
  const [thread, setThread] = useState<Message[]>([]);
  const [loadingThread, setLoadingThread] = useState(false);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [toast, setToast] = useState<Toast | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);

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
      const data = (await api("/api/messages")) as {
        conversations?: Conversation[];
        items?: ReportRef[];
      };
      setConversations(data.conversations ?? []);
      setAboutReports((previous) => mergeAbout(previous, data.items ?? []));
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
        items?: ReportRef[];
      };
      setThread(data.messages ?? []);
      setAboutReports((previous) => mergeAbout(previous, data.items ?? []));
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

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await send();
  }

  function handleDialogClose() {
    if (skipCloseEvent.current) {
      skipCloseEvent.current = false;
      return;
    }
    onClose();
  }

  /** Close the inbox and open the report the message is about, once. */
  function openReport(itemId: number) {
    skipCloseEvent.current = true;
    if (dialogRef.current?.open) dialogRef.current.close();
    if (onOpenReport) onOpenReport(itemId);
    else openItemWindow(itemId);
  }

  const unreadTotal = conversations.reduce((sum, conversation) => sum + conversation.unread, 0);
  const needle = search.trim().toLowerCase();
  const visible = needle
    ? conversations.filter((conversation) =>
        `${conversation.name} ${conversation.preview}`.toLowerCase().includes(needle),
      )
    : conversations;
  const loading = checkingSession || (signedIn && loadingInbox && conversations.length === 0);

  return (
    <dialog
      ref={dialogRef}
      onClose={handleDialogClose}
      aria-labelledby="messages-window-title"
      className="m-auto w-full max-w-[800px] overflow-hidden rounded-2xl border border-[#e2dcc8] p-0 shadow-[0_28px_70px_rgba(10,14,8,0.45)] backdrop:bg-slate-900/25"
      style={{ background: "#fbf8ee" }}
    >
      <section className="flex h-[min(72vh,600px)] flex-col md:flex-row">
        <aside
          className="flex w-full shrink-0 flex-col border-b border-[#e7e1cf] md:w-[250px] md:border-b-0 md:border-r"
          style={{ background: "#fdf6ec" }}
        >
          <div className="flex items-center gap-2 px-4 pb-3 pt-4">
            <span className="text-[#a32a25]">
              <MailIcon />
            </span>
            <h1 id="messages-window-title" className="font-serif text-[16px] font-bold text-[#2c2c24]">
              Messages
            </h1>
            <span className="ml-auto shrink-0 rounded-full bg-[#f7ddd7] px-2 py-0.5 text-[10.5px] font-semibold text-[#a32a25]">
              {unreadTotal} unread
            </span>
          </div>

          <div className="px-3 pb-3">
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search Conversations..."
              aria-label="Search conversations"
              className="w-full rounded-lg border border-[#ddd8c4] bg-white px-2.5 py-1.5 text-[12px] text-[#2e2e26] placeholder:text-[#a29e8a] focus:border-[#b7ab8c] focus:outline-none"
            />
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-3">
            {!signedIn ? (
              <p className="px-2 py-4 text-center font-serif text-[12px] leading-snug text-[#8a8770]">
                Sign in to see your conversations.
              </p>
            ) : visible.length === 0 ? (
              <p className="px-2 py-4 text-center font-serif text-[12px] leading-snug text-[#8a8770]">
                {conversations.length === 0
                  ? "No conversations yet — open a post and message its poster."
                  : "No conversation matches that search."}
              </p>
            ) : (
              <ul className="space-y-0.5">
                {visible.map((conversation) => {
                  const active = conversation.token === activeToken;
                  return (
                    <li key={conversation.token}>
                      <button
                        type="button"
                        onClick={() => void openThread(conversation.token, conversation.name)}
                        aria-current={active ? "true" : undefined}
                        className={`w-full rounded-lg px-2.5 py-2 text-left transition ${
                          active ? "bg-[#f2ecda]" : "hover:bg-[#f6f1e2]"
                        }`}
                      >
                        <span className="flex items-baseline gap-2">
                          <span className="min-w-0 flex-1 truncate text-[12.5px] font-semibold text-[#2c2c24]">
                            {conversation.name}
                          </span>
                          {conversation.unread > 0 && (
                            <span className="flex h-4 min-w-4 items-center justify-center rounded-full bg-[#a32a25] px-1 text-[10px] font-semibold text-white">
                              {conversation.unread > 9 ? "9+" : conversation.unread}
                            </span>
                          )}
                        </span>
                        <span className="mt-0.5 block truncate font-serif text-[11.5px] text-[#6d6b59]">
                          {conversation.preview}
                        </span>
                        {aboutLabel(conversation.aboutItemId, aboutReports) && (
                          <span className="mt-0.5 block truncate text-[10px] font-medium text-[#a4645a]">
                            {aboutLabel(conversation.aboutItemId, aboutReports)}
                          </span>
                        )}
                        <span className="mt-0.5 block text-[10px] text-[#a29e8a]">
                          {new Date(conversation.lastAt).toLocaleDateString(undefined, {
                            month: "short",
                            day: "numeric",
                          })}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </aside>

        <div className="flex min-h-0 min-w-0 flex-1 flex-col">
          <div className="flex items-center gap-2 border-b border-[#e7e1cf] px-4 py-2.5">
            <p className="min-w-0 truncate text-[12px] text-[#6d6b59]">
              {activeToken ? activeName : "No conversation selected"}
            </p>
            <button
              type="button"
              onClick={() => {
                if (dialogRef.current?.open) dialogRef.current.close();
                onClose();
              }}
              aria-label="Close messages"
              className="ml-auto rounded px-1.5 text-[15px] leading-none text-[#8a8770] hover:text-[#2c2c24]"
            >
              ✕
            </button>
          </div>

          {loading ? (
            <div className="flex flex-1 flex-col items-center justify-center gap-3">
              <LoadingSpinner />
              <p className="font-serif text-[12px] text-[#8a8770]">Loading messages…</p>
            </div>
          ) : !signedIn ? (
            <div className="flex flex-1 flex-col items-center justify-center gap-3 px-8 text-center">
              <p className="max-w-[320px] font-serif text-[12.5px] leading-relaxed text-[#6d6b59]">
                Sign in with a @g.msuiit.edu.ph Google account to send and read private messages.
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
          ) : !activeToken ? (
            <div className="flex flex-1 items-center justify-center px-10 text-center">
              <p className="max-w-[340px] font-serif text-[12.5px] leading-relaxed text-[#8a8770]">
                {conversations.length === 0
                  ? "No conversations yet. Open a post, tap its poster, and message them from their profile."
                  : "Pick a conversation on the left to read it."}
              </p>
            </div>
          ) : (
            <>
              <div className="min-h-0 flex-1 space-y-2 overflow-y-auto px-5 py-4">
                {loadingThread ? (
                  <p className="py-6 text-center font-serif text-[12.5px] text-[#8a8770]">
                    Loading thread…
                  </p>
                ) : thread.length === 0 ? (
                  <p className="py-6 text-center font-serif text-[12.5px] text-[#8a8770]">
                    No messages yet — say hello.
                  </p>
                ) : (
                  thread.map((message) => {
                    const outgoing = message.fromToken !== activeToken;
                    const about = aboutLabel(message.itemId, aboutReports);
                    const photo =
                      message.itemId !== null ? aboutReports[message.itemId]?.imageUrl : null;
                    return (
                      <div
                        key={message.id}
                        className={`flex ${outgoing ? "justify-end" : "justify-start"}`}
                      >
                        <div
                          className={`flex max-w-[80%] flex-col ${
                            outgoing ? "items-end" : "items-start"
                          }`}
                        >
                          {about && (
                            <div className="mb-1 flex min-w-0 items-center gap-1.5">
                              <span className="truncate text-[10px] font-medium text-[#a4645a]">
                                {about}
                              </span>
                            </div>
                          )}
                          {photo && message.itemId !== null ? (
                            <div className="relative mb-3 w-[320px] max-w-full">
                              <button
                                type="button"
                                onClick={() => openReport(message.itemId as number)}
                                aria-label={`Open report #${message.itemId}`}
                                className="block w-full overflow-hidden rounded-2xl border border-[#e7e1cf] bg-white transition hover:brightness-[1.03] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7d5a52] focus-visible:ring-offset-2"
                              >
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img
                                  src={photo}
                                  alt={`Photo of report #${message.itemId}`}
                                  className="block h-[190px] w-full object-cover"
                                />
                              </button>
                              {/* The bubble sits on the photo, so a tap still opens the report. */}
                              <div
                                className={`pointer-events-none absolute -bottom-3 w-fit max-w-[88%] rounded-2xl border border-[#e7e1cf] bg-white px-3 py-1.5 shadow-[0_6px_16px_rgba(30,22,10,0.18)]`}
                              >
                                <p className="whitespace-pre-wrap font-serif text-[13px] leading-snug text-[#2e2e26]">
                                  {message.body}
                                </p>
                                <p className="mt-0.5 text-[10px] text-[#a29e8a]">
                                  {new Date(message.createdAt).toLocaleString()}
                                </p>
                              </div>
                            </div>
                          ) : (
                            <div
                              className={`w-fit rounded-2xl px-3 py-1.5 ${
                                outgoing
                                  ? "text-white"
                                  : "border border-[#e7e1cf] bg-white text-[#2e2e26]"
                              }`}
                              style={outgoing ? { background: "#7d5a52" } : undefined}
                            >
                              <p className="whitespace-pre-wrap font-serif text-[13px] leading-snug">
                                {message.body}
                              </p>
                              <p
                                className={`mt-0.5 text-[10px] ${
                                  outgoing ? "text-white/70" : "text-[#a29e8a]"
                                }`}
                              >
                                {new Date(message.createdAt).toLocaleString()}
                              </p>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
                <div ref={bottomRef} />
              </div>

              <form onSubmit={submit} className="border-t border-[#e7e1cf] px-4 py-3">
                <div className="flex items-center gap-2 rounded-full border border-[#ddd8c4] bg-white px-3 py-1.5 focus-within:border-[#b7ab8c]">
                  <input
                    value={draft}
                    onChange={(event) => setDraft(event.target.value)}
                    placeholder="Type a message…"
                    aria-label={`Message ${activeName}`}
                    className="min-w-0 flex-1 bg-transparent text-[12.5px] text-[#2e2e26] placeholder:text-[#a29e8a] focus:outline-none"
                  />
                  <button
                    type="submit"
                    aria-label="Send message"
                    disabled={sending || !draft.trim()}
                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-white transition hover:brightness-110 disabled:opacity-45"
                    style={{ background: "#a4503f" }}
                  >
                    <SendIcon />
                  </button>
                </div>
              </form>
            </>
          )}
        </div>
      </section>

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
    </dialog>
  );
}
