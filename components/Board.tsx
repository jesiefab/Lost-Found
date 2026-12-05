"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { ItemStatus, PublicItem, SearchPayload, Suggestion } from "@/lib/dsa/types";
import type { StoreState } from "@/lib/store/types";
import AlgorithmsPanel from "./AlgorithmsPanel";
import ReportDialog, { type ReportValues } from "./ReportDialog";
import ResultsList from "./ResultsList";
import NotificationBell from "./NotificationBell";
import MessagesButton from "./MessagesButton";
import AuthButton from "./AuthButton";
import SearchBar from "./SearchBar";
import StoreBadge from "./StoreBadge";

const DEBOUNCE_MS = 250;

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

async function signInWithGoogle() {
  const csrfRes = await fetch("/api/auth/csrf");
  const { csrfToken } = (await csrfRes.json()) as { csrfToken: string };
  const form = document.createElement("form");
  form.method = "POST";
  form.action = "/api/auth/signin/google";
  const input = document.createElement("input");
  input.type = "hidden";
  input.name = "csrfToken";
  input.value = csrfToken;
  form.appendChild(input);
  document.body.appendChild(form);
  form.submit();
}

async function signOutWithGoogle() {
  const csrfRes = await fetch("/api/auth/csrf");
  const { csrfToken } = (await csrfRes.json()) as { csrfToken: string };
  const form = document.createElement("form");
  form.method = "POST";
  form.action = "/api/auth/signout";
  const input = document.createElement("input");
  input.type = "hidden";
  input.name = "csrfToken";
  input.value = csrfToken;
  form.appendChild(input);
  document.body.appendChild(form);
  form.submit();
}


export default function Board() {
  const [query, setQuery] = useState("");
  const [kind, setKind] = useState("");
  const [category, setCategory] = useState("");
  const [status, setStatus] = useState("");
  const [from, setFrom] = useState("");
  const [sort, setSort] = useState("newest");
  const [activeChip, setActiveChip] = useState<string | null>(null);
  const [payload, setPayload] = useState<SearchResponse | null>(null);
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  const [suggestionNote, setSuggestionNote] = useState("type to see suggestions");
  const [roundTrip, setRoundTrip] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [hasLoadedOnce, setHasLoadedOnce] = useState(false);
  const [toast, setToast] = useState<Toast | null>(null);
  const [reportOpen, setReportOpen] = useState(false);
  const [signedIn, setSignedIn] = useState(false);
  const [signedInUser, setSignedInUser] = useState("");
  const [showScrollTop, setShowScrollTop] = useState(false);
  const controller = useRef<AbortController | null>(null);

  useEffect(() => {
    fetch("/api/auth/session")
      .then((r) => r.json())
      .then((data: { user?: { name?: string | null; email?: string | null } | null } | null) => {
        const user = data?.user ?? null;
        setSignedIn(Boolean(user));
        setSignedInUser(user?.name || user?.email || "");
      })
      .catch(() => {
        setSignedIn(false);
        setSignedInUser("");
      });
  }, []);

  const showToast = useCallback((message: string, kind: "info" | "error" = "info") => {
    setToast({ message, kind });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 4500);
    return () => clearTimeout(timer);
  }, [toast]);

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
    if (kind) params.set("kind", kind);
    if (category) params.set("category", category);
    if (status) params.set("status", status);
    if (from) params.set("from", from);
    if (sort && sort !== "newest") params.set("sort", sort);

    setLoading(true);
    const started = performance.now();
    try {
      const response = (await api(`/api/search?${params.toString()}`, {
        signal: next.signal,
      })) as SearchResponse;
      if (next.signal.aborted) return;
      setRoundTrip(performance.now() - started);
      setPayload(response);
      setHasLoadedOnce(true);
      void loadSuggestions(trimmed);
    } catch (error) {
      if ((error as Error).name === "AbortError") return;
      showToast((error as Error).message, "error");
    } finally {
      if (!next.signal.aborted) setLoading(false);
    }
  }, [query, kind, category, status, from, sort, loadSuggestions, showToast]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void runSearch();
    }, DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [runSearch]);

  useEffect(() => () => controller.current?.abort(), []);

  useEffect(() => {
    const onScroll = () => setShowScrollTop(window.scrollY > 300);
    window.addEventListener("scroll", onScroll, { passive: true });
    onScroll();
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const markStatus = useCallback(
    async (item: PublicItem, next: ItemStatus) => {
      try {
        await api(`/api/items/${item.id}`, {
          method: "PATCH",
          body: JSON.stringify({ status: next }),
        });
        showToast(`#${item.id} marked ${next}`);
        void runSearch();
      } catch (error) {
        if (error instanceof ApiError && error.status === 401) {
          showToast("Sign in with a @g.msuiit.edu.ph Google account", "error");
          void signInWithGoogle();
          return;
        }
        const unknown = error instanceof ApiError && Boolean(error.body.outcome_unknown);
        showToast(
          unknown
            ? `${(error as Error).message} — the write may have landed; reload when the database answers`
            : (error as Error).message,
          "error",
        );
      }
    },
    [runSearch, showToast],
  );

  const claimItemHandler = useCallback(
    async (item: PublicItem) => {
      try {
        await api(`/api/items/${item.id}/claim`, { method: "POST" });
        showToast(`#${item.id} marked claimed`);
        void runSearch();
      } catch (error) {
        if (error instanceof ApiError && error.status === 401) {
          showToast("Sign in with a @g.msuiit.edu.ph Google account", "error");
          void signInWithGoogle();
          return;
        }
        showToast((error as Error).message, "error");
      }
    },
    [runSearch, showToast],
  );

  const removeItem = useCallback(
    async (item: PublicItem) => {
      if (!window.confirm(`Delete #${item.id} “${item.title}”?`)) return;
      try {
        await api(`/api/items/${item.id}`, {
          method: "DELETE",
        });
        showToast(`#${item.id} deleted`);
        void runSearch();
      } catch (error) {
        if (error instanceof ApiError && error.status === 401) {
          showToast("Sign in with a @g.msuiit.edu.ph Google account", "error");
          void signInWithGoogle();
          return;
        }
        showToast((error as Error).message, "error");
      }
    },
    [runSearch, showToast],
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

  const submitReport = useCallback(
    async (values: ReportValues) => {
      try {
        const created = (await api("/api/items", {
          method: "POST",
          body: JSON.stringify(values),
        })) as { item: { id: number } };
        setReportOpen(false);
        showToast(`Reported #${created.item.id}`);
        void runSearch();
      } catch (error) {
        if (error instanceof ApiError && error.status === 401) {
          showToast("Sign in with a @g.msuiit.edu.ph Google account to report an item", "error");
          void signInWithGoogle();
          return;
        }
        throw error;
      }
    },
    [runSearch, showToast],
  );

  const pickChip = useCallback((value: string) => {
    setActiveChip(value);
    setQuery(value);
  }, []);

  if (!hasLoadedOnce && loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50">
        <div className="flex flex-col items-center gap-3">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-slate-300 border-t-slate-900" />
          <p className="text-sm text-slate-500">Loading…</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-full">
      <header className="sticky top-0 z-40 border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3">
          <h1 className="text-lg font-semibold tracking-tight">Lost &amp; Found</h1>
          <StoreBadge store={payload?.store ?? null} />

          <span className="ml-auto text-xs text-slate-500">
            <span className="font-mono tabular-nums">{payload?.corpus_size ?? 0}</span> items
          </span>
          <button
            type="button"
            onClick={() => void clearSamples()}
            className="rounded-md border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
          >
            Clear sample rows
          </button>
          {signedIn ? (
            <>
              <NotificationBell signedIn={signedIn} />
              <MessagesButton signedIn={signedIn} />
              <a
                href="/my-reports"
                className="rounded-md border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
              >
                My reports
              </a>
              <button
                type="button"
                onClick={() => setReportOpen(true)}
                className="rounded-md bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-700"
              >
                + Report
              </button>
              <button
                type="button"
                onClick={() => { void signOutWithGoogle(); }}
                className="rounded-md border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
              >
                Sign out
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => { void signInWithGoogle(); }}
              className="rounded-md bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700"
            >
              Sign in to report
            </button>
          )}
        </div>
      </header>

      <section className="mx-auto max-w-7xl px-4 pt-4">
        <SearchBar
          query={query}
          onQuery={(value) => {
            setQuery(value);
            setActiveChip(null);
          }}
          kind={kind}
          onKind={setKind}
          category={category}
          onCategory={setCategory}
          status={status}
          onStatus={setStatus}
          from={from}
          onFrom={setFrom}
          sort={sort}
          onSort={setSort}
        />
      </section>

      <main className="mx-auto grid max-w-7xl gap-4 px-4 py-4 lg:grid-cols-[15rem_minmax(0,1fr)_23rem]">
        <aside className="order-2 lg:order-1">
          <h2 className="panel-label mb-2">suggestions</h2>
          <div className="space-y-0.5 text-sm text-slate-500">
            {suggestions.length === 0 ? (
              <p>{suggestionNote}</p>
            ) : (
              suggestions.map((suggestion) => (
                <button
                  key={suggestion.term}
                  type="button"
                  onClick={() => {
                    setQuery(suggestion.term);
                    setActiveChip(null);
                  }}
                  className="flex w-full items-baseline justify-between gap-2 rounded px-1 py-0.5 text-left hover:bg-slate-100"
                >
                  <span className="truncate text-sm text-slate-700">{suggestion.term}</span>
                  <span className="font-mono text-[11px] tabular-nums text-slate-500">
                    {suggestion.df}
                  </span>
                </button>
              ))
            )}
          </div>
        </aside>

        <section className="order-1 min-w-0 lg:order-2">
          <ResultsList
            payload={payload}
            loading={loading}
            onStatus={markStatus}
            onClaim={claimItemHandler}
            onDelete={removeItem}
            sort={sort}
          />
        </section>
      </main>

      <ReportDialog
        open={reportOpen}
        onClose={() => setReportOpen(false)}
        onSubmit={submitReport}
        reporterDefault={signedInUser}
      />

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

      {showScrollTop && (
        <button
          type="button"
          onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
          aria-label="Scroll to top"
          className="fixed bottom-4 left-1/2 z-40 -translate-x-1/2 rounded-full border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 shadow-md hover:bg-slate-100"
        >
          ↑ Top
        </button>
      )}
    </div>
  );
}
