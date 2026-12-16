"use client";

import { useCallback, useEffect, useState } from "react";
import ItemModal from "./ItemModal";
import type { EditValues } from "./EditItemDialog";
import { askConfirm } from "@/lib/confirmDialog";
import { subscribeItemWindow } from "@/lib/itemWindow";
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

/**
 * One floating report window for the whole app. Any part of the UI asks for it
 * with openItemWindow(id), and the card opens over the current page instead of
 * sending the browser to /items/<id>.
 */
export default function ItemWindowHost() {
  const [item, setItem] = useState<PublicItem | null>(null);
  const [signedIn, setSignedIn] = useState(false);
  const [userName, setUserName] = useState("");
  const [toast, setToast] = useState<Toast | null>(null);

  const showToast = useCallback((message: string, kind: "info" | "error" = "info") => {
    setToast({ message, kind });
  }, []);

  useEffect(() => {
    fetch("/api/auth/session")
      .then((r) => r.json())
      .then((data: { user?: { name?: string | null; email?: string | null } | null } | null) => {
        const user = data?.user ?? null;
        setSignedIn(Boolean(user));
        setUserName(user?.name || user?.email || "");
      })
      .catch(() => {
        setSignedIn(false);
        setUserName("");
      });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 4500);
    return () => clearTimeout(timer);
  }, [toast]);

  // The id may not be in the page's own list, so the card is fetched by id.
  useEffect(
    () =>
      subscribeItemWindow((id) => {
        api(`/api/items/${id}`)
          .then((data) => setItem((data as { item: PublicItem }).item))
          .catch((error: Error) => showToast(error.message, "error"));
      }),
    [showToast],
  );

  const markStatus = useCallback(
    async (target: PublicItem, status: ItemStatus) => {
      try {
        const data = (await api(`/api/items/${target.id}`, {
          method: "PATCH",
          body: JSON.stringify({ status }),
        })) as { item: PublicItem };
        setItem({ ...data.item, mine: Boolean(target.mine) });
        showToast(`#${target.id} marked ${status}`);
      } catch (error) {
        if ((error as Error).message.toLowerCase().includes("sign in")) {
          showToast("Sign in with a @g.msuiit.edu.ph Google account", "error");
          void signInWithGoogle();
          return;
        }
        showToast((error as Error).message, "error");
      }
    },
    [showToast],
  );

  const claimItem = useCallback(
    async (target: PublicItem) => {
      try {
        const data = (await api(`/api/items/${target.id}/claim`, {
          method: "POST",
        })) as { alreadyNotified?: boolean };
        showToast(
          data.alreadyNotified
            ? `You already notified the reporter for #${target.id}`
            : `Reporter notified for #${target.id}`,
        );
      } catch (error) {
        if ((error as Error).message.toLowerCase().includes("sign in")) {
          showToast("Sign in with a @g.msuiit.edu.ph Google account", "error");
          void signInWithGoogle();
          return;
        }
        showToast((error as Error).message, "error");
      }
    },
    [showToast],
  );

  const removeItem = useCallback(
    async (target: PublicItem) => {
      const confirmed = await askConfirm({
        title: "Delete this report?",
        message: "This report will be removed from the board. This cannot be undone.",
        detail: `#${target.id} “${target.title}”`,
        confirmLabel: "Delete report",
      });
      if (!confirmed) return;
      try {
        await api(`/api/items/${target.id}`, { method: "DELETE" });
        setItem(null);
        showToast(`#${target.id} deleted`);
      } catch (error) {
        showToast((error as Error).message, "error");
      }
    },
    [showToast],
  );

  const saveItem = useCallback(
    async (target: PublicItem, values: EditValues) => {
      const data = (await api(`/api/items/${target.id}`, {
        method: "PATCH",
        body: JSON.stringify(values),
      })) as { item: PublicItem };
      setItem({ ...data.item, mine: Boolean(target.mine) });
      showToast("Item updated");
    },
    [showToast],
  );

  const messageReporter = useCallback(
    async (target: PublicItem, body: string) => {
      await api("/api/messages", {
        method: "POST",
        body: JSON.stringify({ itemId: target.id, body }),
      });
      showToast(`Private message sent to ${target.reporter || "the reporter"}`);
    },
    [showToast],
  );

  return (
    <>
      <ItemModal
        item={item}
        onClose={() => setItem(null)}
        signedIn={signedIn}
        userName={userName}
        onSignIn={() => void signInWithGoogle()}
        onStatus={(target, status) => void markStatus(target, status)}
        onClaim={(target) => void claimItem(target)}
        onDelete={(target) => void removeItem(target)}
        onSave={saveItem}
        onMessage={messageReporter}
      />

      {toast && (
        <div
          className={
            "fixed bottom-24 left-1/2 z-50 max-w-xl -translate-x-1/2 rounded-lg px-4 py-2 font-fredoka text-sm shadow-lg " +
            (toast.kind === "error" ? "bg-red text-paper" : "bg-olive-deep text-paper")
          }
        >
          {toast.message}
        </div>
      )}
    </>
  );
}
