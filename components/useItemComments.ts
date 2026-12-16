"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { askConfirm } from "@/lib/confirmDialog";

/** One comment as `/api/items/[id]/comments` returns it. */
export type CommentView = {
  id: number;
  itemId: number;
  body: string;
  author: string;
  createdAt: string;
  mine: boolean;
  canDelete: boolean;
};

export type CommentResult = { ok: true } | { ok: false; error: string };

async function failure(response: Response): Promise<string> {
  try {
    const body = (await response.json()) as { error?: string };
    if (body.error) return body.error;
  } catch {
    // the body was not JSON; fall back to the status
  }
  return `HTTP ${response.status}`;
}

/**
 * Comment loading, posting and deleting for one report.
 *
 * The report detail page and the board's report modal both read the same
 * `/api/items/[id]/comments` endpoints; this hook is the only place that
 * talks to them, so the two surfaces cannot drift apart.
 */
export function useItemComments(itemId: number | null) {
  const [comments, setComments] = useState<CommentView[]>([]);
  const [loading, setLoading] = useState(false);
  const [posting, setPosting] = useState(false);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState("");
  const ticket = useRef(0);

  const reload = useCallback(
    async (quiet = false) => {
      if (itemId === null) {
        setComments([]);
        return;
      }
      const current = ++ticket.current;
      if (!quiet) setLoading(true);
      try {
        const response = await fetch(`/api/items/${itemId}/comments`, { cache: "no-store" });
        if (!response.ok) throw new Error(await failure(response));
        const data = (await response.json()) as { comments?: CommentView[] };
        if (current === ticket.current) setComments(data.comments ?? []);
      } catch (loadError) {
        if (current === ticket.current) setError((loadError as Error).message);
      } finally {
        if (current === ticket.current) setLoading(false);
      }
    },
    [itemId],
  );

  useEffect(() => {
    setDraft("");
    setError("");
    void reload();
  }, [reload]);

  const submit = useCallback(async (): Promise<CommentResult> => {
    if (itemId === null) return { ok: false, error: "no report to comment on" };
    const body = draft.trim();
    if (!body) return { ok: false, error: "write a comment first" };
    setPosting(true);
    setError("");
    try {
      const response = await fetch(`/api/items/${itemId}/comments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ body }),
      });
      if (!response.ok) throw new Error(await failure(response));
      setDraft("");
      await reload(true);
      return { ok: true };
    } catch (submitError) {
      const message = (submitError as Error).message;
      setError(message);
      return { ok: false, error: message };
    } finally {
      setPosting(false);
    }
  }, [draft, itemId, reload]);

  /** Returns null when the delete was cancelled at the verification window. */
  const remove = useCallback(
    async (commentId: number): Promise<CommentResult | null> => {
      if (itemId === null) return { ok: false, error: "no report" };
      const confirmed = await askConfirm({
        title: "Delete this comment?",
        message: "The comment will be removed from this report. This cannot be undone.",
        confirmLabel: "Delete comment",
      });
      if (!confirmed) return null;
      try {
        const response = await fetch(`/api/items/${itemId}/comments/${commentId}`, {
          method: "DELETE",
        });
        if (!response.ok) throw new Error(await failure(response));
        await reload(true);
        return { ok: true };
      } catch (deleteError) {
        return { ok: false, error: (deleteError as Error).message };
      }
    },
    [itemId, reload],
  );

  return {
    comments,
    count: comments.length,
    loading,
    posting,
    draft,
    setDraft,
    error,
    setError,
    submit,
    remove,
    reload,
  };
}
