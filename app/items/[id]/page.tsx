"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import NotificationBell from "@/components/NotificationBell";
import MessagesButton from "@/components/MessagesButton";
import EditItemDialog, { type EditValues } from "@/components/EditItemDialog";
import { useCallback, useEffect, useState } from "react";
import type { PublicItem } from "@/lib/dsa/types";

type CommentView = {
  id: number;
  itemId: number;
  body: string;
  author: string;
  createdAt: string;
  mine: boolean;
  canDelete: boolean;
};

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

export default function ItemDetailPage() {
  const params = useParams<{ id: string }>();
  const id = params?.id ?? "";
  const router = useRouter();

  const [item, setItem] = useState<PublicItem | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [loading, setLoading] = useState(true);
  const [comments, setComments] = useState<CommentView[]>([]);
  const [commentsLoading, setCommentsLoading] = useState(true);
  const [signedIn, setSignedIn] = useState(false);
  const [signedInUser, setSignedInUser] = useState("");
  const [draft, setDraft] = useState("");
  const [posting, setPosting] = useState(false);
  const [toast, setToast] = useState<Toast | null>(null);
  const [editOpen, setEditOpen] = useState(false);
  const [messageTarget, setMessageTarget] = useState<{ commentId?: number; name: string } | null>(
    null,
  );
  const [messageDraft, setMessageDraft] = useState("");
  const [messageSending, setMessageSending] = useState(false);

  const showToast = useCallback((message: string, kind: "info" | "error" = "info") => {
    setToast({ message, kind });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 4500);
    return () => clearTimeout(timer);
  }, [toast]);

  const loadItem = useCallback(async () => {
    setLoading(true);
    setNotFound(false);
    try {
      const data = (await api(`/api/items/${id}`)) as { item: PublicItem };
      setItem(data.item ?? null);
    } catch (error) {
      if ((error as Error).message.includes("404") || (error as Error).message.toLowerCase().includes("does not exist")) {
        setNotFound(true);
      } else {
        showToast((error as Error).message, "error");
      }
      setItem(null);
    } finally {
      setLoading(false);
    }
  }, [id, showToast]);

  const loadComments = useCallback(async () => {
    setCommentsLoading(true);
    try {
      const data = (await api(`/api/items/${id}/comments`)) as { comments: CommentView[] };
      setComments(data.comments ?? []);
    } catch (error) {
      showToast((error as Error).message, "error");
    } finally {
      setCommentsLoading(false);
    }
  }, [id, showToast]);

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

  useEffect(() => {
    void loadItem();
    void loadComments();
  }, [loadItem, loadComments]);

  async function submitComment() {
    const text = draft.trim();
    if (!text) return;
    setPosting(true);
    try {
      await api(`/api/items/${id}/comments`, {
        method: "POST",
        body: JSON.stringify({ body: text }),
      });
      setDraft("");
      showToast("Comment posted");
      void loadComments();
    } catch (error) {
      showToast((error as Error).message, "error");
    } finally {
      setPosting(false);
    }
  }

  async function deleteComment(commentId: number) {
    if (!window.confirm("Delete this comment?")) return;
    try {
      await api(`/api/items/${id}/comments/${commentId}`, { method: "DELETE" });
      showToast("Comment deleted");
      void loadComments();
    } catch (error) {
      showToast((error as Error).message, "error");
    }
  }

  async function markReturned() {
    try {
      await api(`/api/items/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ status: "returned" }),
      });
      showToast(`#${id} marked returned`);
      void loadItem();
    } catch (error) {
      showToast((error as Error).message, "error");
    }
  }

  async function deleteItem() {
    if (!item) return;
    if (!window.confirm(`Delete #${item.id} “${item.title}”?`)) return;
    try {
      await api(`/api/items/${id}`, { method: "DELETE" });
      router.push("/");
    } catch (error) {
      showToast((error as Error).message, "error");
    }
  }

  async function sendMessage() {
    const text = messageDraft.trim();
    if (!text || !messageTarget) return;
    const recipient = messageTarget.commentId
      ? { commentId: messageTarget.commentId }
      : { itemId: Number(id) };
    setMessageSending(true);
    try {
      await api("/api/messages", {
        method: "POST",
        body: JSON.stringify({ ...recipient, body: text }),
      });
      setMessageDraft("");
      setMessageTarget(null);
      showToast("Message sent");
    } catch (error) {
      showToast((error as Error).message, "error");
    } finally {
      setMessageSending(false);
    }
  }

  async function submitEdit(values: EditValues) {
    try {
      await api(`/api/items/${id}`, {
        method: "PATCH",
        body: JSON.stringify(values),
      });
      showToast("Item updated");
      setEditOpen(false);
      void loadItem();
    } catch (error) {
      if ((error as Error).message.includes("401") || (error as Error).message.toLowerCase().includes("sign in")) {
        showToast("Sign in with a @g.msuiit.edu.ph Google account", "error");
      } else {
        showToast((error as Error).message, "error");
      }
      throw error;
    }
  }

  if (loading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-slate-300 border-t-slate-900" />
          <p className="text-sm text-slate-500">Loading…</p>
        </div>
      </div>
    );
  }

  if (notFound || !item) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-8">
        <p className="text-sm text-slate-600">This report could not be found.</p>
        <Link href="/" className="mt-3 inline-block text-sm text-blue-600 hover:underline">
          Back to board
        </Link>
      </div>
    );
  }

  return (
    <div className="min-h-full">
      <header className="sticky top-0 z-40 border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-3xl flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3">
          <Link href="/" className="text-lg font-semibold tracking-tight hover:underline">
            Lost &amp; Found
          </Link>
          <h1 className="text-sm font-medium text-slate-500">Report #{item.id}</h1>
          <span className="ml-auto" />
          <NotificationBell signedIn={signedIn} />
          <MessagesButton signedIn={signedIn} />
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

      <main className="mx-auto max-w-3xl px-4 py-6">
        <article className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm">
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
            <h2 className="min-w-0 flex-1 text-base font-semibold leading-snug">{item.title}</h2>
            <span className="rounded-full border border-slate-200 px-2 py-0.5 text-[11px] text-slate-600">
              {item.status} · #{item.id}
            </span>
            {signedIn && !item.mine && (
              <button
                type="button"
                onClick={() => setMessageTarget({ name: item.reporter || "the reporter" })}
                className="rounded-md border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
              >
                Message reporter
              </button>
            )}
            {item.mine && (
              <>
                <button
                  type="button"
                  onClick={() => setEditOpen(true)}
                  className="rounded-md bg-slate-900 px-2.5 py-1 text-xs font-semibold text-white hover:bg-slate-700"
                >
                  Update
                </button>
                {item.status !== "returned" && (
                  <button
                    type="button"
                    onClick={() => void markReturned()}
                    className="rounded-md border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
                  >
                    Mark returned
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => void deleteItem()}
                  className="rounded-md border border-red-200 px-2.5 py-1 text-xs font-medium text-red-700 hover:bg-red-50"
                >
                  Delete
                </button>
              </>
            )}
          </div>

          <p className="mt-1 text-xs text-slate-500">
            {[item.category, item.location, item.date_iso, item.reporter ? `by ${item.reporter}` : ""]
              .filter(Boolean)
              .join(" · ")}
          </p>

          {item.description && (
            <p className="mt-3 text-sm text-slate-700 whitespace-pre-wrap">{item.description}</p>
          )}

          {item.tags.length > 0 && (
            <p className="mt-3 flex flex-wrap gap-1">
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
        </article>

        <section className="mt-6">
          <h3 className="text-sm font-semibold text-slate-700">Comments</h3>

          {commentsLoading ? (
            <p className="mt-2 text-sm text-slate-500">Loading comments…</p>
          ) : comments.length === 0 ? (
            <p className="mt-2 rounded-lg border border-dashed border-slate-300 px-3 py-4 text-sm text-slate-500">
              No comments yet. {signedIn ? "Be the first to leave one." : "Sign in to leave a comment."}
            </p>
          ) : (
            <ul className="mt-2 space-y-2">
              {comments.map((c) => (
                <li key={c.id} className="rounded-lg border border-slate-200 bg-white p-3 shadow-sm">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-700">{c.author}</span>
                    <span className="text-[11px] text-slate-400">
                      {new Date(c.createdAt).toLocaleString()}
                    </span>
                  </div>
                  <p className="mt-1 text-sm text-slate-700 whitespace-pre-wrap">{c.body}</p>
                  {(c.canDelete || (signedIn && !c.mine)) && (
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {signedIn && !c.mine && (
                        <button
                          type="button"
                          onClick={() => setMessageTarget({ commentId: c.id, name: c.author })}
                          className="rounded border border-slate-300 px-2 py-0.5 text-[11px] font-medium text-slate-700 hover:bg-slate-100"
                        >
                          Message
                        </button>
                      )}
                      {c.canDelete && (
                        <button
                          type="button"
                          onClick={() => void deleteComment(c.id)}
                          className="rounded border border-red-200 px-2 py-0.5 text-[11px] font-medium text-red-700 hover:bg-red-50"
                        >
                          Delete
                        </button>
                      )}
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}

          {signedIn ? (
            <div className="mt-3">
              <textarea
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                rows={3}
                placeholder="Write a comment…"
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-slate-500 focus:outline-none"
              />
              <div className="mt-2 flex justify-end">
                <button
                  type="button"
                  onClick={() => void submitComment()}
                  disabled={posting || !draft.trim()}
                  className="rounded-md bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-700 disabled:opacity-50"
                >
                  {posting ? "Posting…" : "Post comment"}
                </button>
              </div>
            </div>
          ) : (
            <div className="mt-3 rounded-lg border border-dashed border-slate-300 px-4 py-4 text-center">
              <p className="text-sm text-slate-600">
                Sign in with a @g.msuiit.edu.ph Google account to leave a comment.
              </p>
              <button
                type="button"
                onClick={() => void postAuth("/api/auth/signin/google")}
                className="mt-3 rounded-md bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700"
              >
                Sign in with Google
              </button>
            </div>
          )}
        </section>
      </main>

      {messageTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4">
          <div className="w-full max-w-md rounded-lg border border-slate-200 bg-white p-4 shadow-xl">
            <div className="flex items-baseline justify-between gap-2">
              <h2 className="text-sm font-semibold text-slate-800">
                Message {messageTarget.name}
              </h2>
              <button
                type="button"
                onClick={() => setMessageTarget(null)}
                className="text-xs text-slate-500 hover:text-slate-800"
              >
                Close
              </button>
            </div>
            <p className="mt-1 text-xs text-slate-500">
              About report #{item.id} “{item.title}”. Only the two of you can read this.
            </p>
            <textarea
              value={messageDraft}
              onChange={(event) => setMessageDraft(event.target.value)}
              rows={4}
              placeholder="Write a private message…"
              className="mt-3 w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-slate-500 focus:outline-none"
            />
            <div className="mt-2 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setMessageTarget(null)}
                className="rounded-md border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void sendMessage()}
                disabled={messageSending || !messageDraft.trim()}
                className="rounded-md bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-700 disabled:opacity-50"
              >
                {messageSending ? "Sending…" : "Send"}
              </button>
            </div>
          </div>
        </div>
      )}

      <EditItemDialog
        open={editOpen}
        item={item}
        onClose={() => setEditOpen(false)}
        onSubmit={submitEdit}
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
    </div>
  );
}
