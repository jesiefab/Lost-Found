"use client";

import { useEffect, useState } from "react";
import type { PublicItem, SearchPayload } from "@/lib/dsa/types";

/** Same two-minute window the presence route filters by. */
const PRESENCE_REFRESH_MS = 30000;

type Props = {
  open: boolean;
  name: string | null;
  signedIn: boolean;
  onClose: () => void;
  onMessage: (name: string, itemTitle: string) => void;
  onSignIn: () => void;
};

export default function ProfileDialog({
  open,
  name,
  signedIn,
  onClose,
  onMessage,
  onSignIn,
}: Props) {
  const [items, setItems] = useState<PublicItem[]>([]);
  const [count, setCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const [active, setActive] = useState(false);
  const [profile, setProfile] = useState<{ bio: string; avatar: string } | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  // The saved picture and bio, so a profile shows what its owner chose.
  useEffect(() => {
    if (!open || !name) {
      setProfile(null);
      return;
    }
    let cancelled = false;
    setProfile(null);
    fetch(`/api/profiles?name=${encodeURIComponent(name)}`, { cache: "no-store" })
      .then((response) => (response.ok ? response.json() : { profiles: {} }))
      .then((data: { profiles?: Record<string, { bio: string; avatar: string }> }) => {
        if (!cancelled) setProfile(data.profiles?.[name.trim().toLowerCase()] ?? null);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [open, name]);

  useEffect(() => {
    if (!open || !name) return;
    let cancelled = false;
    setLoading(true);
    fetch(`/api/search?reporter=${encodeURIComponent(name)}`, { cache: "no-store" })
      .then((response) => response.json() as Promise<SearchPayload>)
      .then((data) => {
        if (cancelled) return;
        setItems((data.items ?? []).slice(0, 4));
        setCount(data.count ?? 0);
      })
      .catch(() => {
        if (cancelled) return;
        setItems([]);
        setCount(0);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, name]);

  // Is this poster on the board right now? Checked on open and kept fresh
  // while the profile stays open.
  useEffect(() => {
    if (!open || !name) {
      setActive(false);
      return;
    }
    const wanted = name.trim().toLowerCase();
    let cancelled = false;
    const check = () => {
      fetch("/api/presence", { cache: "no-store" })
        .then((response) => (response.ok ? response.json() : { active: [] }))
        .then((data: { active?: string[] }) => {
          if (!cancelled) setActive((data.active ?? []).includes(wanted));
        })
        .catch(() => undefined);
    };
    check();
    const timer = setInterval(check, PRESENCE_REFRESH_MS);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [open, name]);

  if (!open || !name) return null;

  return (
    <div
      className="fixed inset-0 z-40 overflow-y-auto bg-black/40 px-3 py-10 backdrop-blur-[1px] sm:px-6"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`${name} — profile`}
        className="mx-auto w-full max-w-sm rounded-2xl border border-black/10 bg-[#fdf8f1] shadow-[0_24px_60px_rgba(0,0,0,0.35)]"
      >
        <div className="flex items-center justify-between px-4 pt-3">
          <h2 className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#a9827d]">
            profile
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close profile"
            className="rounded-full p-1.5 text-slate-500 transition hover:bg-black/[0.06]"
          >
            <svg viewBox="0 0 24 24" aria-hidden="true" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round">
              <path d="M6 6l12 12M18 6 6 18" />
            </svg>
          </button>
        </div>

        <div className="px-5 pb-5 text-center">
          <span className="relative mx-auto mt-1 flex h-16 w-16 items-center justify-center rounded-full bg-[#f3ded6] text-[22px] font-bold uppercase text-[#8d1f1f]">
            {profile?.avatar ? (
              <img
                src={profile.avatar}
                alt={`${name}'s picture`}
                className="h-16 w-16 rounded-full object-cover"
              />
            ) : (
              (name.trim().charAt(0) || "?").toUpperCase()
            )}
            {active && (
              <span
                aria-hidden="true"
                className="absolute bottom-0.5 right-0.5 h-3.5 w-3.5 rounded-full border-2 border-[#fdf8f1] bg-emerald-500"
              />
            )}
          </span>
          {active && (
            <p className="mt-1.5 inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-semibold text-emerald-800">
              <span aria-hidden="true" className="h-2 w-2 rounded-full bg-emerald-500" />
              Active now
            </p>
          )}
          <p className="mt-2 text-[17px] font-bold text-[#3b0d0d]">{name}</p>
          {profile?.bio && (
            <p className="mt-1 mb-1 whitespace-pre-wrap text-[12.5px] leading-relaxed text-[#5c2a26]">
              {profile.bio}
            </p>
          )}
          <p className="text-[12px] text-[#8d5a55]">
            {loading ? "checking their posts…" : `${count} ${count === 1 ? "post" : "posts"} on the board`}
          </p>

          {items.length > 0 && (
            <ul className="mt-3 space-y-1.5 text-left">
              {items.map((item) => (
                <li
                  key={item.id}
                  className="flex items-center gap-2 rounded-lg bg-[#f7ece3] px-2.5 py-1.5"
                >
                  <span
                    className={
                      item.kind === "lost"
                        ? "rounded bg-amber-200/80 px-1.5 py-0.5 text-[9px] font-bold uppercase text-amber-900"
                        : "rounded bg-emerald-200/70 px-1.5 py-0.5 text-[9px] font-bold uppercase text-emerald-900"
                    }
                  >
                    {item.kind}
                  </span>
                  <span className="min-w-0 flex-1 truncate text-[12.5px] text-[#3b0d0d]">
                    {item.title}
                  </span>
                </li>
              ))}
            </ul>
          )}

          <button
            type="button"
            onClick={() =>
              signedIn ? onMessage(name, items[0]?.title ?? "") : onSignIn()
            }
            className="mt-4 w-full rounded-md bg-[#5d1414] px-3.5 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-[#4a0f0f]"
          >
            {signedIn ? `Message ${name.split(" ")[0]}` : "Sign in to message"}
          </button>
        </div>
      </div>
    </div>
  );
}
