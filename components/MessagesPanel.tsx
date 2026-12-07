"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

type ThreadMessage = {
  id: number;
  from: "me" | "them";
  text: string;
  /** The post a message is about, shown above its text. */
  item: string;
  createdAt: string;
};

type Thread = {
  key: string;
  name: string;
  item: string;
  unread: number;
  messages: ThreadMessage[];
};

type InboxRead = {
  threads?: Thread[];
  available?: boolean;
  note?: string;
  error?: string;
};

/** How often an open panel asks the server for new messages. */
const POLL_MS = 5000;

function keyOf(name: string): string {
  return name.trim().toLowerCase().replace(/\s+/g, " ");
}

function clockTime(iso: string): string {
  const date = iso ? new Date(iso) : new Date();
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
}

function Avatar({ size = 44, src }: { size?: number; src?: string }) {
  if (src) {
    return (
      <img src={src} alt="" className="shrink-0 rounded-full object-cover" style={{ width: size, height: size }} />
    );
  }
  return (
    <span
      className="flex shrink-0 items-center justify-center rounded-full bg-[#f3ded6] text-[#8d1f1f]"
      style={{ width: size, height: size }}
    >
      <svg
        viewBox="0 0 24 24"
        aria-hidden="true"
        className="h-[60%] w-[60%]"
        fill="currentColor"
      >
        <circle cx="12" cy="8.5" r="3.6" />
        <path d="M12 13.6c-4 0-6.4 2.2-6.4 4.4 0 1 .6 1.5 1.6 1.5h9.6c1 0 1.6-.5 1.6-1.5 0-2.2-2.4-4.4-6.4-4.4Z" />
      </svg>
    </span>
  );
}

type Props = {
  open: boolean;
  onClose: () => void;
  /**
   * Opened from a poster's profile: start a conversation with them. A caller
   * that also passes `text` wants that message sent on arrival, which is how a
   * "I think this is mine" tap reaches the poster.
   */
  openWith?: {
    name: string;
    item: string;
    text?: string;
    /** Identifies one send, so the same claim is not added twice. */
    requestId?: string;
  } | null;
  /** Told after a send or a read, so the bell can refresh straight away. */
  onActivity?: () => void;
  /** The signed-in account's own picture, for the messages they sent. */
  meAvatar?: string;
};

export default function MessagesPanel({ open, onClose, openWith, onActivity, meAvatar }: Props) {
  const [threads, setThreads] = useState<Thread[]>([]);
  const [activeKey, setActiveKey] = useState<string | null>(null);
  // A conversation the account has started but that has no message yet: it has
  // no row on the server, so its name is held here until the first send.
  const [pending, setPending] = useState<{ name: string; item: string } | null>(null);
  const [draft, setDraft] = useState("");
  const [filter, setFilter] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [sending, setSending] = useState(false);
  // The people in these conversations are posters the board already knows, so
  // their pictures come from the same public profile registry a post uses.
  const [avatars, setAvatars] = useState<Record<string, string>>({});
  // Carries the name it describes, so switching conversations never shows the
  // previous partner's dot while the new answer is loading.
  const [online, setOnline] = useState<{ key: string; active: boolean } | null>(null);
  const threadRef = useRef<HTMLDivElement>(null);
  const sentClaims = useRef(new Set<string>());

  const openWithName = openWith?.name ?? "";
  const openWithItem = openWith?.item ?? "";
  const openWithText = openWith?.text ?? "";
  const openWithRequest = openWith?.requestId ?? "";

  const refresh = useCallback(async () => {
    try {
      const response = await fetch("/api/messages", { cache: "no-store" });
      if (response.status === 401) {
        setThreads([]);
        setNote("Sign in to see your messages.");
        return;
      }
      const data = (await response.json()) as InboxRead;
      if (!response.ok) {
        setNote(data.error ?? "Messages could not be loaded.");
        return;
      }
      setThreads(data.threads ?? []);
      setNote(data.available === false ? (data.note ?? "") : "");
    } catch {
      setNote("Messages could not be loaded — check the connection.");
    }
  }, []);

  async function deliver(toName: string, text: string, item: string): Promise<boolean> {
    try {
      const response = await fetch("/api/messages", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ to: toName, body: text, item }),
      });
      if (!response.ok) {
        const data = (await response.json().catch(() => ({}))) as { error?: string };
        setError(data.error ?? "Message could not be sent.");
        return false;
      }
      setError("");
      return true;
    } catch {
      setError("Message could not be sent — check the connection.");
      return false;
    }
  }

  const people = useMemo(
    () =>
      Array.from(
        new Set(
          [...threads.map((thread) => thread.name), pending?.name ?? "", openWithName]
            .map((name) => name.trim())
            .filter(Boolean),
        ),
      ),
    [threads, pending, openWithName],
  );
  const peopleKey = people.join("\n");

  useEffect(() => {
    if (!open || !peopleKey) return;
    const params = new URLSearchParams();
    for (const name of peopleKey.split("\n")) params.append("name", name);
    let cancelled = false;
    fetch(`/api/profiles?${params.toString()}`, { cache: "no-store" })
      .then((response) => (response.ok ? response.json() : { profiles: {} }))
      .then((data: { profiles?: Record<string, { avatar?: string }> }) => {
        if (cancelled) return;
        const next: Record<string, string> = {};
        for (const [name, profile] of Object.entries(data.profiles ?? {})) {
          if (profile.avatar) next[name] = profile.avatar;
        }
        setAvatars(next);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [open, peopleKey]);

  // While the panel is open it keeps asking for new messages, so a reply from
  // the other account appears without a reload.
  useEffect(() => {
    if (!open) return;
    void refresh();
    const timer = setInterval(() => void refresh(), POLL_MS);
    return () => clearInterval(timer);
  }, [open, refresh]);

  // "Message <poster>" from a profile lands in a conversation with that person,
  // created on first use. A request that carries its own text sends it once.
  useEffect(() => {
    if (!open || !openWithName) return;
    const id = keyOf(openWithName);
    setActiveKey(id);
    setPending((previous) =>
      previous?.name === openWithName ? previous : { name: openWithName, item: openWithItem },
    );
    if (!openWithText) return;
    const once = openWithRequest || `claim:${id}:${openWithText}`;
    if (sentClaims.current.has(once)) return;
    sentClaims.current.add(once);
    void deliver(openWithName, openWithText, openWithItem).then((ok) => {
      if (ok) {
        void refresh();
        onActivity?.();
      }
    });
  }, [open, openWithName, openWithItem, openWithText, openWithRequest, refresh, onActivity]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  const active = useMemo<Thread | null>(() => {
    const found = threads.find((thread) => thread.key === activeKey);
    if (found) return found;
    if (pending && keyOf(pending.name) === activeKey) {
      return { key: keyOf(pending.name), name: pending.name, item: pending.item, unread: 0, messages: [] };
    }
    return threads[0] ?? null;
  }, [threads, activeKey, pending]);

  const unreadTotal = threads.reduce((total, thread) => total + thread.unread, 0);
  const isOnline = Boolean(active && online?.key === active.key && online.active);

  // The header's "Online" is the partner's real heartbeat, not a fixed label:
  // with no heartbeat in the last minute they are offline.
  const activeName = active?.name ?? "";
  useEffect(() => {
    if (!open || !activeName) return;
    const wanted = keyOf(activeName);
    let cancelled = false;
    const check = () => {
      fetch("/api/presence", { cache: "no-store" })
        .then((response) => (response.ok ? response.json() : { active: [] }))
        .then((data: { active?: string[] }) => {
          if (!cancelled) setOnline({ key: wanted, active: (data.active ?? []).includes(wanted) });
        })
        .catch(() => undefined);
    };
    check();
    const timer = setInterval(check, 20000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [open, activeName]);

  useEffect(() => {
    const thread = threadRef.current;
    if (thread) thread.scrollTop = thread.scrollHeight;
  }, [activeKey, active?.messages.length, open]);

  const visible = useMemo(() => {
    const needle = filter.trim().toLowerCase();
    if (!needle) return threads;
    return threads.filter(
      (thread) =>
        thread.name.toLowerCase().includes(needle) ||
        thread.item.toLowerCase().includes(needle) ||
        thread.messages.some((message) => message.text.toLowerCase().includes(needle)),
    );
  }, [threads, filter]);

  if (!open) return null;

  function openConversation(thread: Thread) {
    setActiveKey(thread.key);
    setPending({ name: thread.name, item: thread.item });
    if (thread.unread === 0) return;
    setThreads((previous) =>
      previous.map((entry) => (entry.key === thread.key ? { ...entry, unread: 0 } : entry)),
    );
    void fetch("/api/messages/read", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: thread.name }),
    })
      .then(() => {
        void refresh();
        onActivity?.();
      })
      .catch(() => undefined);
  }

  async function send() {
    const text = draft.trim();
    if (!text || !active || sending) return;
    setSending(true);
    const ok = await deliver(active.name, text, active.item);
    setSending(false);
    if (!ok) return;
    setDraft("");
    setPending({ name: active.name, item: active.item });
    setActiveKey(active.key);
    await refresh();
    onActivity?.();
  }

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
        aria-label="Messages"
        className="mx-auto flex h-[min(80vh,660px)] w-full max-w-5xl overflow-hidden rounded-2xl border border-black/10 bg-[#fdf8f1] shadow-[0_24px_60px_rgba(0,0,0,0.35)]"
      >
        <section className="hidden w-[300px] shrink-0 flex-col border-r border-black/10 bg-[#fbf1ea] p-4 sm:flex">
          <div className="flex items-center gap-2">
            <span className="text-[#6b1414]">
              <svg viewBox="0 0 24 24" aria-hidden="true" className="h-5 w-5" fill="currentColor">
                <path d="M20.5 11.5a8 8 0 0 1-8 8H8.4l-3.9 2 1-4A8 8 0 1 1 20.5 11.5Z" />
              </svg>
            </span>
            <h2 className="text-[18px] font-bold text-[#4a0f0f]">Messages</h2>
            <span className="ml-auto rounded-full bg-[#f3ded6] px-3 py-1 text-[12px] font-semibold text-[#6b1414]">
              {unreadTotal} unread
            </span>
          </div>

          <label className="sr-only" htmlFor="conversation-search">
            Search conversations
          </label>
          <input
            id="conversation-search"
            type="search"
            value={filter}
            onChange={(event) => setFilter(event.target.value)}
            placeholder="Search Conversations..."
            className="mt-3 rounded-xl border border-black/10 bg-white px-3 py-2 text-[13.5px] text-slate-800 shadow-sm outline-none placeholder:text-[#c99a92] focus:border-red-800/40 focus:ring-2 focus:ring-red-800/10"
          />

          {note && (
            <p className="mt-2 rounded-lg bg-[#fbeae7] px-2.5 py-2 text-[11.5px] leading-snug text-[#6b3a35]">
              {note}
            </p>
          )}

          <ul className="mt-3 min-h-0 flex-1 space-y-1 overflow-y-auto">
            {visible.length === 0 ? (
              <li className="px-2 py-6 text-center text-[12.5px] text-slate-500">
                {filter.trim()
                  ? "No conversation matches that."
                  : "No conversations yet — open a post and message its poster."}
              </li>
            ) : (
              visible.map((thread) => {
                const last = thread.messages[thread.messages.length - 1];
                const selected = thread.key === active?.key;
                return (
                  <li key={thread.key}>
                    <button
                      type="button"
                      onClick={() => openConversation(thread)}
                      aria-current={selected ? "true" : undefined}
                      className={
                        "flex w-full items-center gap-3 rounded-lg px-2 py-2.5 text-left transition " +
                        (selected ? "bg-[#f9d3d6]" : "hover:bg-black/[0.04]")
                      }
                    >
                      <Avatar size={40} src={avatars[thread.key]} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[14px] font-semibold text-[#3b0d0d]">
                          {thread.name}
                        </span>
                        <span className="mt-0.5 block truncate text-[12px] text-[#7a4a45]">
                          {last
                            ? `${last.from === "me" ? "You" : thread.name.split(" ")[0]}: ${last.text}`
                            : "No messages yet — say hello"}
                        </span>
                      </span>
                      {thread.unread > 0 && (
                        <span className="h-2 w-2 shrink-0 rounded-full bg-[#c0162a]" />
                      )}
                    </button>
                  </li>
                );
              })
            )}
          </ul>
        </section>

        <section className="flex min-w-0 flex-1 flex-col">
          <header className="flex items-center gap-3 border-b border-black/10 px-4 py-3">
            {active ? (
              <>
                <span className="relative">
                  <Avatar size={40} src={avatars[active.key]} />
                  {isOnline && (
                    <span className="absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full bg-[#3fbf5f] ring-2 ring-[#fdf8f1]" />
                  )}
                </span>
                <span className="min-w-0">
                  <span className="block truncate text-[15px] font-semibold text-[#3b0d0d]">
                    {active.name}
                  </span>
                  <span
                    className={
                      "block text-[12px] font-medium " +
                      (isOnline ? "text-[#3f9e5c]" : "text-slate-500")
                    }
                  >
                    {isOnline ? "Online" : "Offline"}
                  </span>
                </span>
              </>
            ) : (
              <span className="text-[13px] text-slate-500">No conversation selected</span>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close messages"
              className="ml-auto rounded-full p-2 text-slate-500 transition hover:bg-black/[0.06]"
            >
              <svg viewBox="0 0 24 24" aria-hidden="true" className="h-4 w-4" fill="currentColor">
                <circle cx="12" cy="5.5" r="1.6" />
                <circle cx="12" cy="12" r="1.6" />
                <circle cx="12" cy="18.5" r="1.6" />
              </svg>
            </button>
          </header>

          <div ref={threadRef} className="min-h-0 flex-1 space-y-3 overflow-y-auto px-4 py-4">
            {!active && (
              <p className="mx-auto mt-10 max-w-[80%] text-center text-[13px] leading-relaxed text-slate-500">
                No conversations yet. Open a post, tap its poster, and message them from their
                profile.
              </p>
            )}
            {active?.messages.length === 0 && (
              <p className="mx-auto max-w-[85%] rounded-lg bg-[#fbeae7] px-3 py-2 text-center text-[12.5px] leading-relaxed text-[#6b3a35]">
                Say hello to {active.name.split(" ")[0]}
                {active.item ? ` about “${active.item}”` : ""}.
              </p>
            )}
            {active?.messages.map((message) => {
              const mine = message.from === "me";
              return (
                <div
                  key={message.id}
                  className={"flex items-end gap-2 " + (mine ? "justify-end" : "justify-start")}
                >
                  {!mine && <Avatar size={30} src={active ? avatars[active.key] : undefined} />}
                  <div
                    className={
                      "max-w-[75%] rounded-xl px-3 py-2 text-[13.5px] leading-snug shadow-sm " +
                      (mine ? "bg-[#6b1414] text-white" : "bg-[#fbeae7] text-[#3b0d0d]")
                    }
                  >
                    {message.item && (
                      <p className="mb-1 rounded-md border border-black/10 bg-white/85 px-2 py-1 text-[11.5px] font-semibold text-[#6b1414]">
                        {message.item}
                      </p>
                    )}
                    <p>{message.text}</p>
                    <p
                      className={
                        "mt-1 text-right text-[11px] " + (mine ? "text-white/70" : "text-slate-500")
                      }
                    >
                      {clockTime(message.createdAt)}
                    </p>
                  </div>
                  {mine && <Avatar size={30} src={meAvatar} />}
                </div>
              );
            })}
          </div>

          {error && (
            <p className="mx-4 mb-1 rounded-md bg-red-50 px-2 py-1 text-[11.5px] text-red-700">
              {error}
            </p>
          )}

          <form
            onSubmit={(event) => {
              event.preventDefault();
              void send();
            }}
            className="flex items-center gap-2 border-t border-black/10 px-4 py-3"
          >
            <div className="flex min-w-0 flex-1 items-center gap-2 rounded-full border border-black/10 bg-white px-3 py-2 shadow-sm">
              <span className="text-slate-400" aria-hidden="true">
                <svg
                  viewBox="0 0 24 24"
                  className="h-4 w-4"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={1.8}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M20 11.5 12.6 19a4.2 4.2 0 0 1-6-6l7.6-7.6a2.8 2.8 0 0 1 4 4L10.6 17a1.4 1.4 0 0 1-2-2l6.6-6.6" />
                </svg>
              </span>
              <label className="sr-only" htmlFor="message-draft">
                Type a message
              </label>
              <input
                id="message-draft"
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
                placeholder="Type a message..."
                className="min-w-0 flex-1 bg-transparent text-[13.5px] text-slate-800 outline-none placeholder:text-[#c99a92]"
              />
            </div>
            <button
              type="submit"
              aria-label="Send message"
              disabled={!active || !draft.trim() || sending}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#6b1414] text-white transition hover:bg-[#4a0f0f] disabled:opacity-50"
            >
              <svg
                viewBox="0 0 24 24"
                aria-hidden="true"
                className="h-4 w-4"
                fill="none"
                stroke="currentColor"
                strokeWidth={2}
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M4 12 20 4l-8 16-2.2-6.2L4 12Z" />
              </svg>
            </button>
          </form>
        </section>
      </div>
    </div>
  );
}
