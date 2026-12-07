"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { displayNameOf, type SessionUser } from "@/lib/session";

type Props = {
  user: SessionUser;
  /** "dark" sits on the maroon sidebar, "light" in the white header. */
  tone?: "light" | "dark";
  onEditProfile: () => void;
  onSignOut: () => void;
};

const MENU_WIDTH = 216;

/**
 * The menu is drawn in a portal at the gear's screen position: the sidebar
 * scrolls (`overflow-y-auto`), so an absolutely positioned popover inside it
 * would be clipped and sit under the account avatar.
 */
export default function SettingsMenu({ user, tone = "light", onEditProfile, onSignOut }: Props) {
  const [open, setOpen] = useState(false);
  const [spot, setSpot] = useState<{ top?: number; bottom?: number; left: number } | null>(null);
  const button = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);

  const place = useCallback(() => {
    const rect = button.current?.getBoundingClientRect();
    if (!rect) return;
    const spaceBelow = window.innerHeight - rect.bottom;
    const left = Math.min(Math.max(8, rect.right - MENU_WIDTH), window.innerWidth - MENU_WIDTH - 8);
    // Near the bottom of the screen (the sidebar card) it opens upward, the way
    // a menu should flip, so it never runs off the edge.
    if (spaceBelow < 190) setSpot({ bottom: window.innerHeight - rect.top + 8, left });
    else setSpot({ top: rect.bottom + 8, left });
  }, []);

  useEffect(() => {
    if (open) place();
  }, [open, place]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: MouseEvent) => {
      const target = event.target as Node;
      if (!button.current?.contains(target) && !menu.current?.contains(target)) setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    const onReflow = () => place();
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    window.addEventListener("resize", onReflow);
    window.addEventListener("scroll", onReflow, true);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("resize", onReflow);
      window.removeEventListener("scroll", onReflow, true);
    };
  }, [open, place]);

  const dark = tone === "dark";

  return (
    <>
      <button
        ref={button}
        type="button"
        aria-label="Settings"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((previous) => !previous)}
        className={
          "shrink-0 rounded-full p-1.5 transition " +
          (dark
            ? "text-white/80 hover:bg-white/15 hover:text-white"
            : "text-[#7a1b1b] hover:bg-red-50")
        }
      >
        <svg
          viewBox="0 0 24 24"
          aria-hidden="true"
          className="h-[18px] w-[18px]"
          fill="none"
          stroke="currentColor"
          strokeWidth={1.8}
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <circle cx="12" cy="12" r="3.1" />
          <path d="M19.4 15a1.6 1.6 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.6 1.6 0 0 0-1.8-.3 1.6 1.6 0 0 0-.9 1.5V21a2 2 0 1 1-4 0v-.1A1.6 1.6 0 0 0 9.2 19a1.6 1.6 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.6 1.6 0 0 0 .3-1.8 1.6 1.6 0 0 0-1.5-.9H3a2 2 0 1 1 0-4h.1A1.6 1.6 0 0 0 5 9.2a1.6 1.6 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.6 1.6 0 0 0 1.8.3H9.4a1.6 1.6 0 0 0 .9-1.5V3a2 2 0 1 1 4 0v.1a1.6 1.6 0 0 0 .9 1.5 1.6 1.6 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.6 1.6 0 0 0-.3 1.8v.1a1.6 1.6 0 0 0 1.5.9H21a2 2 0 1 1 0 4h-.1a1.6 1.6 0 0 0-1.5.9Z" />
        </svg>
      </button>

      {open &&
        spot &&
        createPortal(
          <div
            ref={menu}
            role="menu"
            aria-label="Settings"
            style={{
              position: "fixed",
              top: spot.top,
              bottom: spot.bottom,
              left: spot.left,
              width: MENU_WIDTH,
            }}
            className="z-[70] overflow-hidden rounded-xl border border-black/10 bg-[#fdf7f3] p-1.5 shadow-[0_16px_40px_rgba(0,0,0,0.35)]"
          >
            <p className="truncate px-2 pb-1.5 pt-1 text-[11px] font-medium text-[#8d6b63]">
              Signed in as {displayNameOf(user)}
            </p>
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(false);
                onEditProfile();
              }}
              className="flex w-full items-center gap-2.5 rounded-lg px-2 py-2 text-left text-[12.5px] font-medium text-[#3b0d0d] transition hover:bg-[#f6e3e0]"
            >
              <svg
                viewBox="0 0 24 24"
                aria-hidden="true"
                className="h-4 w-4 shrink-0 text-[#8d1f1f]"
                fill="none"
                stroke="currentColor"
                strokeWidth={1.9}
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <circle cx="12" cy="8" r="3.6" />
                <path d="M4.8 20a7.2 7.2 0 0 1 14.4 0" />
              </svg>
              Edit profile
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(false);
                onSignOut();
              }}
              className="flex w-full items-center gap-2.5 rounded-lg px-2 py-2 text-left text-[12.5px] font-medium text-[#8d1f1f] transition hover:bg-[#f6e3e0]"
            >
              <svg
                viewBox="0 0 24 24"
                aria-hidden="true"
                className="h-4 w-4 shrink-0"
                fill="none"
                stroke="currentColor"
                strokeWidth={1.9}
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M15 4h3.2A1.8 1.8 0 0 1 20 5.8v12.4A1.8 1.8 0 0 1 18.2 20H15" />
                <path d="M10 8.5 13.5 12 10 15.5M13.5 12H4" />
              </svg>
              Sign out
            </button>
          </div>,
          document.body,
        )}
    </>
  );
}
