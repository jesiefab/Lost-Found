"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useState } from "react";
import type { ItemStatus, PublicItem } from "@/lib/dsa/types";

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

const KIND_FILTERS = [
  { value: "", label: "All" },
  { value: "found", label: "Found" },
  { value: "lost", label: "Lost" },
] as const;

export default function MyReportsPage() {
  return (
    <Suspense fallback={<p className="p-8 text-center text-sm text-slate-500">Loading…</p>}>
      <MyReportsContent />
    </Suspense>
  );
}

function MyReportsContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const kindParam = searchParams?.get("kind");
  const kind = kindParam === "found" || kindParam === "lost" ? kindParam : "";
  const [signedIn, setSignedIn] = useState(false);
  const [loading, setLoading] = useState(true);
  const [items, setItems] = useState<PublicItem[]>([]);
  const [toast, setToast] = useState<Toast | null>(null);
  const visible = kind ? items.filter((item) => item.kind === kind) : items;

  const showToast = useCallback((message: string, kind: "info" | "error" = "info") => {
    setToast({ message, kind });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 4500);
    return () => clearTimeout(timer);
  }, [toast]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const sessionRes = await fetch("/api/auth/session");
      const sessionData = (await sessionRes.json()) as { user?: unknown } | null;
      const isSignedIn = Boolean(sessionData?.user);
      setSignedIn(isSignedIn);
      if (!isSignedIn) {
        setItems([]);
        return;
      }
      const data = (await api("/api/items/mine")) as { items: PublicItem[] };
      setItems(data.items ?? []);
    } catch (error) {
      showToast((error as Error).message, "error");
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    void load();
  }, [load]);

  async function markStatus(item: PublicItem, next: ItemStatus) {
    try {
      await api(`/api/items/${item.id}`, {
        method: "PATCH",
        body: JSON.stringify({ status: next }),
      });
      showToast(`#${item.id} marked ${next}`);
      void load();
    } catch (error) {
      showToast((error as Error).message, "error");
    }
  }

  async function removeItem(item: PublicItem) {
    if (!window.confirm(`Delete #${item.id} “${item.title}”?`)) return;
    try {
      await api(`/api/items/${item.id}`, { method: "DELETE" });
      showToast(`#${item.id} deleted`);
      void load();
    } catch (error) {
      showToast((error as Error).message, "error");
    }
  }

  return (
    <div className="min-h-full">
      <header className="sticky top-0 z-40 border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3">
          <h1 className="text-lg font-semibold tracking-tight">My reports</h1>
          <a
            href="/"
            className="ml-auto rounded-md border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
          >
            Back to board
          </a>
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-4 py-6">
        {!signedIn && !loading ? (
          <div className="rounded-lg border border-dashed border-slate-300 px-4 py-8 text-center">
            <p className="text-sm text-slate-600">
              Sign in with a @g.msuiit.edu.ph Google account to see your reported items.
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
        ) : (
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {KIND_FILTERS.map((option) => {
                const active = option.value === kind;
                return (
                  <button
                    key={option.label}
                    type="button"
                    onClick={() =>
                      router.replace(option.value ? `/my-reports?kind=${option.value}` : "/my-reports")
                    }
                    aria-pressed={active}
                    className={active ? "chip chip-active" : "chip"}
                  >
                    {option.label}
                  </button>
                );
              })}
              <span className="ml-auto text-xs text-slate-500">
                {visible.length} {visible.length === 1 ? "item" : "items"} reported by you
              </span>
            </div>
            {visible.length === 0 ? (
              <p className="rounded-lg border border-dashed border-slate-300 px-3 py-6 text-sm text-slate-500">
                {items.length === 0
                  ? "You haven't reported anything yet."
                  : `Nothing marked “${kind}” yet.`}
              </p>
            ) : (
              visible.map((item) => (
              <article
                key={item.id}
                className="relative rounded-lg border border-slate-200 bg-white p-3 shadow-sm transition hover:border-slate-300 hover:shadow"
              >
                <div className="flex flex-wrap items-start gap-2">
                  <span
                    className={
                      item.kind === "lost"
                        ? "rounded bg-amber-100 px-1.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-amber-800"
                        : "rounded bg-emerald-100 px-1.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-emerald-800"
                    }
                  >
                    {item.kind}
                  </span>
                  <h3 className="min-w-0 flex-1 text-sm font-semibold leading-snug">
                    <Link href={`/items/${item.id}`} className="hover:underline after:absolute after:inset-0">{item.title}</Link>
                  </h3>
                  <span className="rounded-full border border-slate-200 px-2 py-0.5 text-[11px] text-slate-600">
                    {item.status} · #{item.id}
                  </span>
                </div>

                <p className="mt-1 text-xs text-slate-500">
                  {[item.category, item.location, item.date_iso, item.reporter ? `by ${item.reporter}` : ""]
                    .filter(Boolean)
                    .join(" · ")}
                </p>

                {item.description && (
                  <p className="mt-1 line-clamp-2 text-sm text-slate-700">{item.description}</p>
                )}

                {item.tags.length > 0 && (
                  <p className="mt-1 flex flex-wrap gap-1">
                    {item.tags.map((tag) => (
                      <span
                        key={tag}
                        className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-600"
                      >
                        {tag}
                      </span>
                    ))}
                  </p>
                )}

                <div className="relative z-10 mt-2 flex flex-wrap gap-1.5">
                  {!item.mine && (
                    <button
                      type="button"
                      onClick={() => void markStatus(item, "claimed")}
                      className="rounded border border-slate-300 px-2 py-0.5 text-[11px] font-medium text-slate-700 hover:bg-slate-100"
                    >
                      I think this is mine
                    </button>
                  )}
                  {item.mine && (
                    <>
                      <button
                        type="button"
                        onClick={() => void markStatus(item, "returned")}
                        className="rounded border border-slate-300 px-2 py-0.5 text-[11px] font-medium text-slate-700 hover:bg-slate-100"
                      >
                        Returned
                      </button>
                      <button
                        type="button"
                        onClick={() => void removeItem(item)}
                        className="rounded border border-red-200 px-2 py-0.5 text-[11px] font-medium text-red-700 hover:bg-red-50"
                      >
                        Delete
                      </button>
                    </>
                  )}
                </div>
              </article>
              ))
            )}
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