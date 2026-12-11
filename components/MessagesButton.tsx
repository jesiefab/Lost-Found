"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

/** Navbar entry to the inbox, with the same polling cadence as the bell. */
export default function MessagesButton({ signedIn }: { signedIn: boolean }) {
  const [unread, setUnread] = useState(0);

  useEffect(() => {
    if (!signedIn) return;
    let cancelled = false;
    const load = async () => {
      try {
        const response = await fetch("/api/messages");
        if (!response.ok) return;
        const data = (await response.json()) as { unread?: number };
        if (!cancelled) setUnread(data.unread ?? 0);
      } catch {
        // the inbox page surfaces the error; the badge stays quiet
      }
    };
    void load();
    const interval = setInterval(() => void load(), 30000);
    const onFocus = () => void load();
    window.addEventListener("focus", onFocus);
    return () => {
      cancelled = true;
      clearInterval(interval);
      window.removeEventListener("focus", onFocus);
    };
  }, [signedIn]);

  if (!signedIn) return null;

  return (
    <Link
      href="/messages"
      className="relative rounded-md border border-olive/25 px-2.5 py-1 text-xs font-medium text-ink/75 hover:bg-cream"
    >
      Messages
      {unread > 0 && (
        <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-accent px-1 text-[10px] font-semibold text-paper">
          {unread > 9 ? "9+" : unread}
        </span>
      )}
    </Link>
  );
}
