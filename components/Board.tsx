"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ItemStatus, PublicItem, SearchPayload, Suggestion } from "@/lib/dsa/types";
import type { StoreState } from "@/lib/store/types";
import AlgorithmsPanel from "./AlgorithmsPanel";
import EditProfileDialog from "./EditProfileDialog";
import ItemDialog from "./ItemDialog";
import MessagesPanel from "./MessagesPanel";
import ProfileDialog from "./ProfileDialog";
import NotificationsMenu from "./NotificationsMenu";
import NotificationsPanel from "./NotificationsPanel";
import type { Thread } from "@/lib/messages";
import type { Notification } from "@/lib/notifications";
import { showDiagnostics } from "@/lib/flags";
import { readRecentSearches, rememberSearch } from "@/lib/recent-searches";
import { displayNameOf, ownerNames, type SessionUser } from "@/lib/session";
import ReportDialog, { type ReportValues } from "./ReportDialog";
import ResultsList from "./ResultsList";
import SearchBar from "./SearchBar";
import SettingsMenu from "./SettingsMenu";
import StoreBadge from "./StoreBadge";

const OWNER_KEY = "lf-owner-token";
const DEBOUNCE_MS = 150;
/** How long a search must sit still before it counts as "recently searched". */
const RECENT_PAUSE_MS = 1500;

const NAV = ["My Finds", "My Losts", "Messages", "Notifications"];

type SearchResponse = SearchPayload & { store: StoreState };
type Toast = { message: string; kind: "info" | "error" };

class ApiError extends Error {
  status: number;
  body: Record<string, unknown>;

  constructor(message: string, status: number, body: Record<string, unknown>) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.body = body;
  }
}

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
    throw new ApiError(
      typeof body.error === "string" ? body.error : `HTTP ${response.status}`,
      response.status,
      body,
    );
  }
  return body;
}

function ownerToken(): string {
  let token = localStorage.getItem(OWNER_KEY);
  if (!token) {
    token =
      typeof crypto !== "undefined" && crypto.randomUUID
        ? crypto.randomUUID()
        : `t-${Date.now()}-${Math.random().toString(16).slice(2)}`;
    localStorage.setItem(OWNER_KEY, token);
  }
  return token;
}

// Seed rows are written with a predictable token (sample-001 …) so the demo can
// exercise update and delete on them; they have no real owner.
function tokenFor(item: PublicItem): string {
  return item.is_sample ? `sample-${String(item.id).padStart(3, "0")}` : ownerToken();
}

/** Which day group a stored notification belongs in (local calendar). */
function noteDay(iso: string): Notification["day"] {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "Today";
  const now = new Date();
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  if (date.getTime() >= start) return "Today";
  if (date.getTime() >= start - 86_400_000) return "Yesterday";
  return "Earlier";
}

type StoredNoteRow = {
  id: number;
  kind: Notification["kind"];
  title: string;
  body: string;
  item_id: number | null;
  created_at: string;
  read_at: string | null;
};

/** A row from /api/notifications → the shape the bell and panel render. */
function storedNote(row: StoredNoteRow): Notification {
  const date = new Date(row.created_at);
  const valid = !Number.isNaN(date.getTime());
  return {
    id: `note:${row.id}`,
    kind: row.kind,
    title: row.title,
    body: row.body,
    time: valid
      ? date.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })
      : "",
    day: noteDay(row.created_at),
    unread: !row.read_at,
    at: valid ? date.getTime() : 0,
    itemId: row.item_id ?? null,
  };
}

/** One shared audio context, so the chime never clones output devices. */
let chimeContext: AudioContext | null = null;

function audioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  if (chimeContext) return chimeContext;
  const Ctor =
    window.AudioContext ??
    (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  try {
    chimeContext = new Ctor();
  } catch {
    return null;
  }
  return chimeContext;
}

function scheduleChime(context: AudioContext): void {
  const start = context.currentTime;
  [880, 1174.66, 1567.98].forEach((frequency, index) => {
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.type = "sine";
    oscillator.frequency.value = frequency;
    const at = start + index * 0.12;
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(0.26, at + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.28);
    oscillator.connect(gain);
    gain.connect(context.destination);
    oscillator.start(at);
    oscillator.stop(at + 0.3);
  });
}

/** Two soft rising tones; browsers only let it play after a real gesture. */
function playNotificationChime(): void {
  const context = audioContext();
  if (!context) return;
  if (context.state === "running") {
    scheduleChime(context);
    return;
  }
  // Scheduling on a suspended context can be dropped; wait for resume.
  void context
    .resume()
    .then(() => {
      if (context.state === "running") scheduleChime(context);
    })
    .catch(() => undefined);
}

/** The two chosen sounds; the chime is the fallback if playback is blocked. */
let chatAudio: HTMLAudioElement | null = null;
let generalAudio: HTMLAudioElement | null = null;

function sound(src: string): HTMLAudioElement | null {
  try {
    const audio = new Audio(src);
    audio.preload = "auto";
    audio.volume = 0.75;
    return audio;
  } catch {
    return null;
  }
}

function playSound(audio: HTMLAudioElement | null): void {
  if (!audio) {
    playNotificationChime();
    return;
  }
  try {
    audio.currentTime = 0;
    void audio.play().catch(() => playNotificationChime());
  } catch {
    playNotificationChime();
  }
}

function playChatNotification(): void {
  if (!chatAudio) chatAudio = sound("/sounds/chat-notification.mp3");
  playSound(chatAudio);
}

function playGeneralNotification(): void {
  if (!generalAudio) generalAudio = sound("/sounds/general-notification.mp3");
  playSound(generalAudio);
}

/** Identifies one notice's content, so a refreshed copy is not "new". */
function noteSignature(note: Notification): string {
  return `${note.id}|${note.title}|${note.body}|${note.unread ? 1 : 0}`;
}

function LogoMark() {
  return (
    <img
      src="/lost-found-logo.png"
      alt=""
      aria-hidden="true"
      width={40}
      height={40}
      className="h-10 w-10 shrink-0 object-contain"
    />
  );
}

export default function Board() {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("");
  const [status, setStatus] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [activeChip, setActiveChip] = useState<string | null>(null);
  const [payload, setPayload] = useState<SearchResponse | null>(null);
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  const [suggestionNote, setSuggestionNote] = useState("type to see suggestions");
  const [roundTrip, setRoundTrip] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<Toast | null>(null);
  const [reportOpen, setReportOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [messagesOpen, setMessagesOpen] = useState(false);
  const [notifMenuOpen, setNotifMenuOpen] = useState(false);
  const [editProfileOpen, setEditProfileOpen] = useState(false);
  const [recentSearches, setRecentSearches] = useState<string[]>([]);
  // The bell is this account's inbox: unread messages, asked for from the
  // server so one sent from another device or account still shows up.
  const [inbox, setInbox] = useState<Thread[]>([]);
  // Published reports, possible matches, returned items and approved claims,
  // kept on the server so they survive a reload and reach another device.
  const [storedNotes, setStoredNotes] = useState<Notification[]>([]);
  const controller = useRef<AbortController | null>(null);
  const [user, setUser] = useState<SessionUser | null>(null);
  // "My Finds" / "My Losts" in the sidebar filter the board to what this
  // account posted; empty means the whole board.
  const [mine, setMine] = useState<"" | "found" | "lost">("");
  // The post whose details/comments are open, and the poster profile opened
  // from it (which can start a conversation).
  const [openItem, setOpenItem] = useState<PublicItem | null>(null);
  const [profileName, setProfileName] = useState<string | null>(null);
  const [messageTarget, setMessageTarget] = useState<{
    name: string;
    item: string;
    text?: string;
    requestId?: string;
  } | null>(null);

  // The signed-in account lives in an HTTP-only cookie, so it is asked for
  // after mount: the server render and the first client render stay identical.
  useEffect(() => {
    let cancelled = false;
    fetch("/api/session", { cache: "no-store" })
      .then((response) => (response.ok ? response.json() : { user: null }))
      .then((data: { user?: SessionUser | null }) => {
        if (!cancelled) setUser(data.user ?? null);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  // While the board is open the account counts as active, so other people see
  // the green dot when they open this profile.
  useEffect(() => {
    if (!user) return;
    const beat = () => {
      void fetch("/api/presence", { method: "POST" }).catch(() => undefined);
    };
    beat();
    const timer = setInterval(beat, 30000);
    // Closing or leaving the page says so at once instead of waiting for the
    // one-minute window to expire on its own.
    const leave = () => {
      void fetch("/api/presence", { method: "DELETE", keepalive: true }).catch(() => undefined);
    };
    window.addEventListener("pagehide", leave);
    return () => {
      clearInterval(timer);
      window.removeEventListener("pagehide", leave);
    };
  }, [user]);

  const refreshInbox = useCallback(async () => {
    if (!user) return;
    try {
      const response = await fetch("/api/messages", { cache: "no-store" });
      if (!response.ok) return;
      const data = (await response.json()) as { threads?: Thread[] };
      setInbox(data.threads ?? []);
    } catch {
      // Messaging being unreachable must not stop the board from working.
    }
  }, [user]);

  const refreshNotifications = useCallback(async () => {
    if (!user) return;
    try {
      const response = await fetch("/api/notifications", { cache: "no-store" });
      if (!response.ok) return;
      const data = (await response.json()) as { notifications?: StoredNoteRow[] };
      setStoredNotes((data.notifications ?? []).map(storedNote));
    } catch {
      // The bell being unreachable must not stop the board from working.
    }
  }, [user]);

  useEffect(() => {
    if (!user) {
      setInbox([]);
      setStoredNotes([]);
      return;
    }
    void refreshInbox();
    void refreshNotifications();
    // Asking often is what makes a new message (and its chime) feel immediate.
    const timer = setInterval(() => {
      void refreshInbox();
      void refreshNotifications();
    }, 5000);
    // Coming back to the tab asks once rather than waiting for the next tick.
    const refreshNow = () => {
      if (document.visibilityState !== "visible") return;
      void refreshInbox();
      void refreshNotifications();
    };
    document.addEventListener("visibilitychange", refreshNow);
    window.addEventListener("focus", refreshNow);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", refreshNow);
      window.removeEventListener("focus", refreshNow);
    };
  }, [user, refreshInbox, refreshNotifications]);

  const notes = useMemo<Notification[]>(() => {
    const fromMessages = inbox
      .filter((thread) => thread.unread > 0)
      .map((thread) => {
        const last = thread.messages[thread.messages.length - 1];
        const at = last ? new Date(last.createdAt).getTime() : Date.now();
        return {
          id: `message:${thread.key}`,
          kind: "message" as const,
          title: `${thread.name} sent you ${thread.unread > 1 ? `${thread.unread} messages` : "a message"}`,
          body: last?.text ?? "",
          time: last
            ? new Date(last.createdAt).toLocaleTimeString([], {
                hour: "numeric",
                minute: "2-digit",
              })
            : "",
          day: "Today" as const,
          unread: true,
          at: Number.isNaN(at) ? Date.now() : at,
        };
      });
    // Newest first, across both sources, so a fresh notice is at the top.
    return [...storedNotes, ...fromMessages].sort((a, b) => (b.at ?? 0) - (a.at ?? 0));
  }, [inbox, storedNotes]);

  // Anything that appears in the bell while this page is open gets a chime.
  // The first pass only records what was already there, so opening the board
  // does not ring for old unread notices.
  const seenNotes = useRef<Set<string> | null>(null);
  useEffect(() => {
    const signatures = new Set(notes.map(noteSignature));
    if (!user) {
      seenNotes.current = null;
      return;
    }
    const previous = seenNotes.current;
    seenNotes.current = signatures;
    if (!previous) return;
    const fresh = notes.filter((note) => note.unread && !previous.has(noteSignature(note)));
    if (fresh.length === 0) return;
    // A new chat message and other notices each have their own sound.
    if (fresh.some((note) => note.kind === "message")) playChatNotification();
    else playGeneralNotification();
  }, [notes, user]);

  // Audio needs one real gesture before the browser will let it play. Keep the
  // listeners until the context is actually running, not just the first click.
  useEffect(() => {
    const unlock = () => {
      // Fetch both sounds during the gesture so the first one is instant.
      if (!chatAudio) chatAudio = sound("/sounds/chat-notification.mp3");
      if (!generalAudio) generalAudio = sound("/sounds/general-notification.mp3");
      chatAudio?.load();
      generalAudio?.load();
      const context = audioContext();
      if (!context) return;
      void context.resume().catch(() => undefined);
      if (context.state !== "running") return;
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("keydown", unlock);
      window.removeEventListener("touchstart", unlock);
    };
    window.addEventListener("pointerdown", unlock);
    window.addEventListener("keydown", unlock);
    window.addEventListener("touchstart", unlock);
    unlock();
    return () => {
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("keydown", unlock);
      window.removeEventListener("touchstart", unlock);
    };
  }, []);

  const showToast = useCallback((message: string, kind: "info" | "error" = "info") => {
    setToast({ message, kind });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 4500);
    return () => clearTimeout(timer);
  }, [toast]);

  // A failed or cancelled return from Google lands back here with a reason.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const reason = params.get("signin");
    if (!reason) return;
    showToast(
      reason === "cancelled"
        ? "Google sign-in was cancelled"
        : "Google sign-in didn't finish — try again",
      "error",
    );
    params.delete("signin");
    const search = params.toString();
    window.history.replaceState(
      {},
      "",
      `${window.location.pathname}${search ? `?${search}` : ""}`,
    );
  }, [showToast]);

  const loadSuggestions = useCallback(async (text: string) => {
    const token = (text.split(/\s+/)[0] ?? "").toLowerCase();
    if (token.length < 2) {
      setSuggestions([]);
      setSuggestionNote("type to see suggestions");
      return;
    }
    try {
      const data = (await api(`/api/suggest?prefix=${encodeURIComponent(token.slice(0, 16))}`)) as {
        suggestions: Suggestion[];
      };
      setSuggestions(data.suggestions);
      setSuggestionNote(data.suggestions.length ? "" : "no terms under that prefix");
    } catch {
      setSuggestions([]);
      setSuggestionNote("suggestions unavailable");
    }
  }, []);

  const runSearch = useCallback(async () => {
    controller.current?.abort();
    const next = new AbortController();
    controller.current = next;

    const params = new URLSearchParams();
    const trimmed = query.trim();
    if (trimmed) params.set("q", trimmed);
    if (category) params.set("category", category);
    if (status) params.set("status", status);
    if (from) params.set("from", from);
    if (to) params.set("to", to);
    if (mine) params.set("mine", mine);

    setLoading(true);
    const started = performance.now();
    try {
      const response = (await api(`/api/search?${params.toString()}`, {
        signal: next.signal,
      })) as SearchResponse;
      if (next.signal.aborted) return;
      setRoundTrip(performance.now() - started);
      setPayload(response);
      void loadSuggestions(trimmed);
    } catch (error) {
      if ((error as Error).name === "AbortError") return;
      showToast((error as Error).message, "error");
    } finally {
      if (!next.signal.aborted) setLoading(false);
    }
  }, [query, category, status, from, to, mine, loadSuggestions, showToast]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void runSearch();
    }, DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [runSearch]);

  useEffect(() => () => controller.current?.abort(), []);

  const markStatus = useCallback(
    async (item: PublicItem, next: ItemStatus) => {
      try {
        await api(`/api/items/${item.id}`, {
          method: "PATCH",
          headers: { "X-Owner-Token": tokenFor(item) },
          body: JSON.stringify({ status: next }),
        });
        showToast(`#${item.id} marked ${next}`);
        void runSearch();
        void refreshNotifications();
      } catch (error) {
        const unknown = error instanceof ApiError && Boolean(error.body.outcome_unknown);
        showToast(
          unknown
            ? `${(error as Error).message} — the write may have landed; reload when the database answers`
            : (error as Error).message,
          "error",
        );
      }
    },
    [runSearch, showToast, refreshNotifications],
  );

  const removeItem = useCallback(
    async (item: PublicItem) => {
      if (!window.confirm(`Delete #${item.id} “${item.title}”?`)) return;
      try {
        await api(`/api/items/${item.id}`, {
          method: "DELETE",
          headers: { "X-Owner-Token": tokenFor(item) },
        });
        showToast(`#${item.id} deleted`);
        void runSearch();
      } catch (error) {
        showToast((error as Error).message, "error");
      }
    },
    [runSearch, showToast],
  );

  // Marking a post returned and removing it are the poster's own actions:
  // everyone else sees the card without those buttons. The API checks the
  // same rule again.
  const canManage = useCallback(
    (item: PublicItem) => {
      if (!user) return false;
      if (item.is_sample) return showDiagnostics;
      return ownerNames(user).includes(item.reporter.trim().toLowerCase());
    },
    [user],
  );

  const clearSamples = useCallback(async () => {
    if (!window.confirm("Delete all 500 sample rows? Real rows are kept.")) return;
    try {
      const data = (await api("/api/samples", { method: "DELETE" })) as { removed: number };
      showToast(`Removed ${data.removed} sample rows`);
      void runSearch();
    } catch (error) {
      showToast((error as Error).message, "error");
    }
  }, [runSearch, showToast]);

  // /signin is a route handler that answers with a redirect to Google, so it
  // must be a real document navigation, not a client-side route change.
  const goToSignIn = useCallback(() => {
    window.location.assign("/signin?next=/browse");
  }, []);

  // "I think this is mine" opens a conversation with the poster that already
  // carries the post and the claim. The status itself stays the poster's call,
  // so the claim never changes the card.
  const claimItem = useCallback(
    (item: PublicItem) => {
      if (!user) {
        goToSignIn();
        return;
      }
      const poster = item.reporter.trim();
      setMessageTarget({
        name: poster || "the poster",
        item: `#${item.id} · ${item.title}`,
        text: "I think this is mine",
        requestId: `claim-${item.id}-${Date.now()}`,
      });
    },
    [goToSignIn, user],
  );

  const submitReport = useCallback(
    async (values: ReportValues) => {
      // The reporter is stamped from the session cookie server-side, so a
      // signed-in submit goes through either way. Only bounce when the account
      // really is signed out.
      if (!user) {
        setReportOpen(false);
        goToSignIn();
        return;
      }
      const created = (await api("/api/items", {
        method: "POST",
        headers: { "X-Owner-Token": ownerToken() },
        body: JSON.stringify(values),
      })) as { item: { id: number } };
      setReportOpen(false);
      showToast(`Reported #${created.item.id}`);
      void runSearch();
      // Fetch the new notice straight away instead of at the next poll.
      void refreshNotifications();
    },
    // `user` must be listed: the session arrives after mount, so a memo without
    // it would keep the initial null and send signed-in users to Google.
    [runSearch, showToast, user, goToSignIn, refreshNotifications],
  );

  const startReport = useCallback(() => {
    if (!user) {
      goToSignIn();
      return;
    }
    setReportOpen(true);
  }, [goToSignIn, user]);

  const signOut = useCallback(() => {
    // The session cookie is HTTP-only, so only the server can remove it.
    void fetch("/api/session", { method: "DELETE" }).catch(() => undefined);
    void fetch("/api/presence", { method: "DELETE" }).catch(() => undefined);
    setUser(null);
    setMine("");
    setOpenItem(null);
    setProfileName(null);
    setMessageTarget(null);
    setReportOpen(false);
    setNotifMenuOpen(false);
    setNotificationsOpen(false);
    setMessagesOpen(false);
    setEditProfileOpen(false);
    showToast("Signed out — sign in to report an item");
  }, [showToast]);

  const pickChip = useCallback((value: string) => {
    setActiveChip(value);
    setQuery(value);
  }, []);

  // Read after mount: localStorage does not exist during the server render.
  useEffect(() => {
    setRecentSearches(readRecentSearches());
  }, []);

  // A search counts once the visitor stops typing for a moment, so the history
  // holds whole queries rather than every prefix on the way to one.
  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 2) return;
    const timer = setTimeout(() => setRecentSearches(rememberSearch(trimmed)), RECENT_PAUSE_MS);
    return () => clearTimeout(timer);
  }, [query]);

  // Switching between the whole board and one of the personal views starts from
  // a clean slate, so a leftover query cannot hide the posters' own items.
  const showMine = useCallback((next: "" | "found" | "lost") => {
    setMine(next);
    setQuery("");
    setCategory("");
    setStatus("");
    setFrom("");
    setTo("");
    setActiveChip(null);
  }, []);

  const markAllNotificationsRead = useCallback(() => {
    setInbox((previous) => previous.map((thread) => ({ ...thread, unread: 0 })));
    setStoredNotes((previous) => previous.map((note) => ({ ...note, unread: false })));
    void fetch("/api/messages", { method: "PATCH" })
      .then(() => refreshInbox())
      .catch(() => undefined);
    void fetch("/api/notifications", { method: "PATCH" })
      .then(() => refreshNotifications())
      .catch(() => undefined);
  }, [refreshInbox, refreshNotifications]);

  const openNotification = useCallback(
    (id: string) => {
      // A stored notice is read on the server, so the count drops everywhere.
      if (id.startsWith("note:")) {
        const numeric = Number(id.slice("note:".length));
        const note = storedNotes.find((entry) => entry.id === id);
        setStoredNotes((previous) =>
          previous.map((entry) => (entry.id === id ? { ...entry, unread: false } : entry)),
        );
        void fetch("/api/notifications", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ids: [numeric] }),
        })
          .then(() => refreshNotifications())
          .catch(() => undefined);
        setNotifMenuOpen(false);
        setNotificationsOpen(false);
        // A notice about a post (returned, approved, match) opens that post.
        if (note?.itemId) {
          void api(`/api/items/${note.itemId}`)
            .then((data) => setOpenItem((data as { item: PublicItem }).item))
            .catch(() =>
              showToast("That post is no longer on the board", "error"),
            );
        }
        return;
      }
      // A message notice is a shortcut into the conversation itself.
      if (id.startsWith("message:")) {
        const partner = id.slice("message:".length);
        setInbox((previous) =>
          previous.map((thread) => (thread.key === partner ? { ...thread, unread: 0 } : thread)),
        );
        void fetch("/api/messages/read", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name: partner }),
        })
          .then(() => refreshInbox())
          .catch(() => undefined);
        setNotifMenuOpen(false);
        setNotificationsOpen(false);
        setMessagesOpen(true);
        return;
      }
    },
    [refreshInbox, refreshNotifications, storedNotes, showToast],
  );

  const unread = notes.filter((note) => note.unread).length;
  const unreadMessages = inbox.reduce((total, thread) => total + thread.unread, 0);

  return (
    <div className="board-backdrop min-h-screen">
      <header className="sticky top-0 z-40 border-b border-black/5 bg-white shadow-[0_1px_3px_rgba(0,0,0,0.12)]">
        <div className="flex min-h-[3.5rem] flex-wrap items-center gap-x-3 gap-y-2 px-4 py-2">
          <Link
            href="/"
            aria-label="Back to the MSU-IIT Lost and Found home page"
            className="flex items-center gap-2 rounded transition hover:opacity-80 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#7a1b1b]/40"
          >
            <LogoMark />
            <h1 className="text-[17px] font-bold tracking-tight text-[#6b1414]">Lost &amp; Found</h1>
          </Link>
          {/* Storage source, row count, sample-row cleanup: build/ops detail, so
              it only shows when NEXT_PUBLIC_SHOW_DIAGNOSTICS=1. */}
          {showDiagnostics && <StoreBadge store={payload?.store ?? null} />}

          <span className="ml-auto" aria-hidden="true" />

          {showDiagnostics && (
            <>
              <span className="text-[11px] text-slate-500">
                <span className="font-mono tabular-nums">{payload?.corpus_size ?? 0}</span> items
              </span>
              <button
                type="button"
                onClick={() => void clearSamples()}
                className="rounded-md border border-slate-200 px-2.5 py-1 text-[11px] font-medium text-slate-600 transition hover:bg-slate-100"
              >
                Clear sample rows
              </button>
            </>
          )}

          {user && (
          <div className="relative">
          <button
            type="button"
            data-notifications-trigger=""
            aria-label={unread > 0 ? `Notifications, ${unread} unread` : "Notifications"}
            aria-haspopup="dialog"
            aria-expanded={notifMenuOpen}
            onClick={() => setNotifMenuOpen((previous) => !previous)}
            className="relative rounded-full p-1.5 text-[#7a1b1b] transition hover:bg-red-50"
          >
            <svg
              viewBox="0 0 24 24"
              aria-hidden="true"
              className="h-5 w-5"
              fill="none"
              stroke="currentColor"
              strokeWidth={1.8}
              strokeLinecap="round"
            >
              <path d="M18 8a6 6 0 1 0-12 0c0 5-2 6-2 6h16s-2-1-2-6" />
              <path d="M10.3 20a2 2 0 0 0 3.4 0" />
            </svg>
            {unread > 0 && (
              <span className="absolute right-1 top-1 h-2 w-2 rounded-full bg-red-600 ring-2 ring-white" />
            )}
          </button>

          <NotificationsMenu
            open={notifMenuOpen}
            onClose={() => setNotifMenuOpen(false)}
            notes={notes}
            onMarkAllRead={markAllNotificationsRead}
            onOpenNote={openNotification}
            onViewAll={() => {
              setNotifMenuOpen(false);
              setNotificationsOpen(true);
            }}
          />
          </div>
          )}

          {/* Signed in, the report action is the floating button at the bottom
              right; signed out it stays here so the sign-in prompt is visible. */}
          {!user && (
            <button
              type="button"
              onClick={startReport}
              className="whitespace-nowrap rounded-md bg-[#5d1414] px-3.5 py-1.5 text-xs font-semibold text-white shadow-sm transition hover:bg-[#4a0f0f]"
            >
              Sign in to report
            </button>
          )}
        </div>
      </header>

      <div className="flex">
        {user && (
        <aside className="sidebar-surface sticky top-14 hidden h-[calc(100vh-3.5rem)] w-[248px] shrink-0 flex-col overflow-y-auto text-white shadow-[2px_0_12px_rgba(0,0,0,0.25)] lg:flex">
          {/* flex-1 keeps the account card pinned to the bottom of the sidebar
              whether or not the diagnostics panel is shown. */}
          <nav aria-label="Board sections" className="flex-1 pt-3">
            {NAV.map((label) => {
              if (label === "My Finds" || label === "My Losts") {
                const value = label === "My Finds" ? "found" : "lost";
                const active = mine === value;
                return (
                  <button
                    key={label}
                    type="button"
                    aria-pressed={active}
                    onClick={() => showMine(active ? "" : value)}
                    className={"sidebar-link w-full text-left" + (active ? " sidebar-link-active" : "")}
                  >
                    {label}
                  </button>
                );
              }
              if (label === "Notifications" || label === "Messages") {
                return (
                  <button
                    key={label}
                    type="button"
                    onClick={() =>
                      label === "Messages" ? setMessagesOpen(true) : setNotificationsOpen(true)
                    }
                    aria-label={
                      label === "Messages" && unreadMessages > 0
                        ? `Messages, ${unreadMessages} unread`
                        : label
                    }
                    className="sidebar-link flex w-full items-center gap-2 text-left"
                  >
                    {label}
                    {label === "Messages" && unreadMessages > 0 && (
                      <span
                        aria-hidden="true"
                        className="h-2 w-2 shrink-0 rounded-full bg-[#ff4d4d] shadow-[0_0_0_2px_rgba(93,20,20,0.6)]"
                      />
                    )}
                  </button>
                );
              }
              return (
                <span key={label} className="sidebar-link">
                  {label}
                </span>
              );
            })}
          </nav>

          {showDiagnostics && (
            <div className="mt-auto space-y-3 px-4 pb-4 pt-6">
              <AlgorithmsPanel payload={payload} roundTrip={roundTrip} />
            </div>
          )}

          <div className="flex items-center gap-2.5 border-t border-white/15 px-4 py-3">
            <span className="relative shrink-0" title="Active now">
              {user.avatar ? (
                <img
                  src={user.avatar}
                  alt=""
                  className="h-9 w-9 rounded-full object-cover"
                />
              ) : (
                <span className="flex h-9 w-9 items-center justify-center rounded-full bg-white/90 text-[11px] font-bold text-[#6b1414]">
                  {displayNameOf(user).charAt(0).toUpperCase()}
                </span>
              )}
              <span
                aria-hidden="true"
                className="absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-[#5d1414] bg-emerald-400"
              />
              <span className="sr-only">Active now</span>
            </span>
            <span className="min-w-0 flex-1 leading-tight">
              <span className="block truncate text-[13px] font-semibold text-white">
                {displayNameOf(user)}
              </span>
              <span className="block truncate text-[11px] text-white/60">{user.email}</span>
            </span>
            <SettingsMenu
              user={user}
              tone="dark"
              onEditProfile={() => setEditProfileOpen(true)}
              onSignOut={signOut}
            />
          </div>
        </aside>
        )}

        <main className="min-w-0 flex-1 px-4 py-5 sm:px-6 lg:px-7">
          {user && (
            <div className="mb-3 flex flex-wrap items-center gap-2 text-white lg:hidden">
              <button
                type="button"
                aria-pressed={mine === "found"}
                onClick={() => showMine(mine === "found" ? "" : "found")}
                className={
                  "rounded-full border px-3 py-1 text-[11px] font-medium transition " +
                  (mine === "found"
                    ? "border-white bg-white text-[#6b1414]"
                    : "border-white/40 bg-white/10 text-white hover:bg-white/20")
                }
              >
                My Finds
              </button>
              <button
                type="button"
                aria-pressed={mine === "lost"}
                onClick={() => showMine(mine === "lost" ? "" : "lost")}
                className={
                  "rounded-full border px-3 py-1 text-[11px] font-medium transition " +
                  (mine === "lost"
                    ? "border-white bg-white text-[#6b1414]"
                    : "border-white/40 bg-white/10 text-white hover:bg-white/20")
                }
              >
                My Losts
              </button>
            </div>
          )}

          <SearchBar
            query={query}
            onQuery={(value) => {
              setQuery(value);
              setActiveChip(null);
            }}
            category={category}
            onCategory={setCategory}
            status={status}
            onStatus={setStatus}
            from={from}
            onFrom={setFrom}
            to={to}
            onTo={setTo}
            activeChip={activeChip}
            onChip={pickChip}
            recent={recentSearches}
            onRecent={(value) => {
              setQuery(value);
              setActiveChip(null);
            }}
          />

          <div className="mt-4 rounded-lg border border-white/15 bg-black/15 px-3 py-2 backdrop-blur-sm">
            <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-white/60">
              suggestions
            </p>
            {suggestions.length === 0 ? (
              <p className="mt-1 text-[12px] text-white/70">{suggestionNote}</p>
            ) : (
              <div className="mt-1 flex flex-wrap gap-1.5">
                {suggestions.map((suggestion) => (
                  <button
                    key={suggestion.term}
                    type="button"
                    onClick={() => {
                      setQuery(suggestion.term);
                      setActiveChip(null);
                    }}
                    className="inline-flex items-baseline gap-1.5 rounded-full border border-white/25 bg-white/15 px-2.5 py-0.5 text-[11px] text-white transition hover:bg-white/25"
                  >
                    <span className="truncate">{suggestion.term}</span>
                    <span className="font-mono text-[10px] tabular-nums text-white/60">
                      {suggestion.df}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {mine && (
            <div className="mt-4 flex flex-wrap items-center gap-2 rounded-lg border border-white/15 bg-black/15 px-3 py-2 text-white backdrop-blur-sm">
              <p className="text-[12px]">
                Showing only {mine === "found" ? "items you found" : "items you lost"}.
              </p>
              <button
                type="button"
                onClick={() => showMine("")}
                className="rounded border border-white/30 px-2 py-0.5 text-[11px] font-medium text-white/90 transition hover:bg-white/15"
              >
                Show all items
              </button>
            </div>
          )}

          <div className="mt-5">
            <ResultsList
              payload={payload}
              loading={loading}
              onStatus={markStatus}
              onClaim={claimItem}
              onDelete={removeItem}
              canManage={canManage}
              onOpen={setOpenItem}
              emptyNote={
                mine === "found"
                  ? "You haven't posted anything you found yet."
                  : mine === "lost"
                    ? "You haven't posted anything you lost yet."
                    : undefined
              }
            />
          </div>

          {showDiagnostics && user && (
            <div className="mt-4 lg:hidden">
              <AlgorithmsPanel payload={payload} roundTrip={roundTrip} variant="light" />
            </div>
          )}
        </main>
      </div>

      <ReportDialog
        open={reportOpen}
        onClose={() => setReportOpen(false)}
        onSubmit={submitReport}
        reporterName={user ? displayNameOf(user) : undefined}
      />

      <ItemDialog
        open={Boolean(openItem)}
        item={openItem}
        user={user}
        onClose={() => setOpenItem(null)}
        onOpenProfile={setProfileName}
        onSignIn={() => {
          setOpenItem(null);
          goToSignIn();
        }}
      />

      <ProfileDialog
        open={Boolean(profileName)}
        name={profileName}
        signedIn={Boolean(user)}
        onClose={() => setProfileName(null)}
        onMessage={(name, itemTitle) => setMessageTarget({ name, item: itemTitle })}
        onSignIn={() => {
          setProfileName(null);
          goToSignIn();
        }}
      />

      <NotificationsPanel
        open={notificationsOpen}
        onClose={() => setNotificationsOpen(false)}
        notes={notes}
        onMarkAllRead={markAllNotificationsRead}
        onOpenNote={openNotification}
      />

      <EditProfileDialog
        open={editProfileOpen}
        user={user}
        onClose={() => setEditProfileOpen(false)}
        onSaved={(next) => {
          setUser(next);
          showToast("Profile saved");
        }}
      />

      <MessagesPanel
        open={messagesOpen || Boolean(messageTarget)}
        openWith={messageTarget}
        onActivity={refreshInbox}
        meAvatar={user?.avatar}
        onClose={() => {
          setMessagesOpen(false);
          setMessageTarget(null);
        }}
      />

      {user && (
        <button
          type="button"
          onClick={startReport}
          className="fixed bottom-5 right-5 z-40 whitespace-nowrap rounded-full bg-[#5d1414] px-6 py-3.5 text-[15px] font-semibold text-white shadow-[0_10px_28px_rgba(0,0,0,0.35)] transition hover:bg-[#4a0f0f] hover:shadow-[0_12px_32px_rgba(0,0,0,0.42)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#7a1b1b]/40 sm:bottom-6 sm:right-6 sm:px-7 sm:text-[16px]"
        >
          + Report
        </button>
      )}

      {toast && (
        <div
          className={
            "fixed bottom-4 left-1/2 z-50 max-w-xl -translate-x-1/2 rounded-lg px-4 py-2 text-sm shadow-lg " +
            (toast.kind === "error" ? "bg-red-600 text-white" : "bg-[#4a0f0f] text-white")
          }
        >
          {toast.message}
        </div>
      )}
    </div>
  );
}
