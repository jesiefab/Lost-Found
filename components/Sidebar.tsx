"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  getBoardScope,
  setBoardScope,
  subscribeBoardScope,
  toggleBoardScope,
} from "@/lib/boardScope";

type SessionUser = {
  name?: string | null;
  email?: string | null;
  image?: string | null;
} | null;

type NavKey = "browse" | "finds" | "losts" | "messages" | "notifications";

const NAV: { key: NavKey; href: string; label: string }[] = [
  { key: "browse", href: "/", label: "Browse" },
  { key: "finds", href: "/my-reports?kind=found", label: "My Finds" },
  { key: "losts", href: "/my-reports?kind=lost", label: "My Losts" },
  { key: "messages", href: "/messages", label: "Messages" },
  { key: "notifications", href: "/notifications", label: "Notifications" },
];

const ICON_CLASS = "h-5 w-5 shrink-0";

function MenuIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      className={ICON_CLASS}
      aria-hidden="true"
    >
      <path d="M4 7h16M4 12h16M4 17h16" />
    </svg>
  );
}

function GearIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-[18px] w-[18px] shrink-0"
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="3.1" />
      <path d="M12 3.6v2M12 18.4v2M4.8 7.9l1.7 1M17.5 15.1l1.7 1M4.8 16.1l1.7-1M17.5 8.9l1.7-1" />
    </svg>
  );
}

function PersonIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      className="h-5 w-5 shrink-0"
      aria-hidden="true"
    >
      <circle cx="12" cy="8.5" r="3.2" />
      <path d="M5.5 19a6.5 6.5 0 0 1 13 0" />
    </svg>
  );
}

function NavIcon({ name }: { name: NavKey }) {
  if (name === "browse") {
    return (
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
        strokeLinejoin="round"
        className={ICON_CLASS}
        aria-hidden="true"
      >
        <rect x="4" y="4" width="6.5" height="6.5" rx="1.2" />
        <rect x="13.5" y="4" width="6.5" height="6.5" rx="1.2" />
        <rect x="4" y="13.5" width="6.5" height="6.5" rx="1.2" />
        <rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.2" />
      </svg>
    );
  }
  if (name === "finds") {
    return (
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
        strokeLinejoin="round"
        className={ICON_CLASS}
        aria-hidden="true"
      >
        <path d="M3.5 7.5h17" />
        <path d="M5.5 7.5V18a1.5 1.5 0 0 0 1.5 1.5h10a1.5 1.5 0 0 0 1.5-1.5V7.5" />
        <path d="M9 7.5V6a1.5 1.5 0 0 1 1.5-1.5h3A1.5 1.5 0 0 1 15 6v1.5" />
      </svg>
    );
  }
  if (name === "losts") {
    return (
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
        className={ICON_CLASS}
        aria-hidden="true"
      >
        <circle cx="10.8" cy="10.8" r="6.3" />
        <path d="m15.6 15.6 4 4" />
      </svg>
    );
  }
  if (name === "messages") {
    return (
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
        strokeLinejoin="round"
        className={ICON_CLASS}
        aria-hidden="true"
      >
        <path d="M20 12a8 8 0 0 1-11.6 7.1L4.5 20.2l1.2-3.7A8 8 0 1 1 20 12Z" />
      </svg>
    );
  }
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={ICON_CLASS}
      aria-hidden="true"
    >
      <path d="M12 3.5a5 5 0 0 0-5 5v3.2l-1.4 2.6a1 1 0 0 0 .9 1.7h11a1 1 0 0 0 .9-1.7L17 11.7V8.5a5 5 0 0 0-5-5Z" />
      <path d="M10 19a2 2 0 0 0 4 0" />
    </svg>
  );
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

export default function Sidebar({
  collapsed,
  onToggle,
  onNavigate,
  onOpenMessages,
  onOpenNotifications,
}: {
  collapsed: boolean;
  onToggle: () => void;
  onNavigate?: () => void;
  onOpenMessages: () => void;
  onOpenNotifications: () => void;
}) {
  const pathname = usePathname() || "/";
  const router = useRouter();
  const searchParams = useSearchParams();
  const kind = searchParams?.get("kind") ?? "";
  const [scope, setScope] = useState(getBoardScope);

  useEffect(() => subscribeBoardScope(setScope), []);

  const [user, setUser] = useState<SessionUser>(null);
  const [unreadMessages, setUnreadMessages] = useState(0);
  const [unreadNotifications, setUnreadNotifications] = useState(0);
  const [menuOpen, setMenuOpen] = useState(false);
  const [openMenuOnExpand, setOpenMenuOnExpand] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  const signIn = useCallback(() => postAuth("/api/auth/signin/google"), []);
  const signOut = useCallback(() => postAuth("/api/auth/signout"), []);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/auth/session")
      .then((response) => response.json())
      .then((data: { user?: SessionUser } | null) => {
        if (!cancelled) setUser(data?.user ?? null);
      })
      .catch(() => {
        if (!cancelled) setUser(null);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const signedIn = Boolean(user);

  useEffect(() => {
    if (!signedIn) {
      setUnreadMessages(0);
      setUnreadNotifications(0);
      return;
    }
    let cancelled = false;
    const load = async () => {
      try {
        const [messagesRes, notificationsRes] = await Promise.all([
          fetch("/api/messages"),
          fetch("/api/notifications"),
        ]);
        if (cancelled) return;
        if (messagesRes.ok) {
          const data = (await messagesRes.json()) as { unread?: number };
          setUnreadMessages(data.unread ?? 0);
        }
        if (notificationsRes.ok) {
          const data = (await notificationsRes.json()) as { unread?: number };
          setUnreadNotifications(data.unread ?? 0);
        }
      } catch {
        // the inbox and notifications pages surface their own errors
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

  useEffect(() => {
    if (!menuOpen) return;
    const handler = (event: MouseEvent) => {
      if (!menuRef.current?.contains(event.target as Node)) setMenuOpen(false);
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [menuOpen]);

  // The account menu only fits inside the expanded sidebar. If the user opens
  // it from the collapsed rail, show it as soon as the sidebar expands.
  useEffect(() => {
    if (collapsed) {
      setMenuOpen(false);
      return;
    }
    if (openMenuOnExpand) {
      setMenuOpen(true);
      setOpenMenuOnExpand(false);
    }
  }, [collapsed, openMenuOnExpand]);

  const activeKey: NavKey | null = pathname === "/"
    ? scope.mine && scope.kind === "found"
      ? "finds"
      : scope.mine && scope.kind === "lost"
        ? "losts"
        : "browse"
    : pathname.startsWith("/messages")
      ? "messages"
      : pathname.startsWith("/notifications")
        ? "notifications"
        : pathname === "/my-reports" && kind === "found"
          ? "finds"
          : pathname === "/my-reports" && kind === "lost"
            ? "losts"
            : null;

  const displayName = user
    ? user.name?.trim() || user.email?.split("@")[0] || "Signed in"
    : "Sign in";
  const subLabel = user ? user.email || "Google account" : "Google account";
  const initials = (user?.name?.trim() || user?.email || "?")
    .split(/\s+/)
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  return (
    <aside
      id="app-sidebar"
      aria-label="Sidebar"
      style={{ background: "linear-gradient(180deg, rgb(var(--red)) 0%, rgb(var(--brick)) 55%, rgb(var(--red-deep)) 100%)" }}
      className={`fixed inset-y-0 left-0 z-50 flex flex-col overflow-visible border-r border-olive/15 shadow-[4px_0_24px_rgba(15,23,42,0.12)] transition-[width] duration-200 ease-out ${collapsed ? "w-16" : "w-60"
        }`}
    >
      <div
        className={`flex items-center gap-1.5 pb-2 pt-3 ${collapsed ? "justify-center px-2" : "px-2.5"
          }`}
      >
        <button
          type="button"
          onClick={onToggle}
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          aria-expanded={!collapsed}
          aria-controls="app-sidebar"
          className="rounded-md p-1.5 text-paper/90 transition hover:bg-paper/10 hover:text-paper focus:outline-none focus-visible:ring-2 focus-visible:ring-paper/70"
        >
          <MenuIcon />
        </button>
        {!collapsed && (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/logo.svg"
              alt=""
              className="h-6 w-6 shrink-0 rounded-full object-contain"
            />
            <span className="truncate text-[13px] font-semibold tracking-wide text-paper">
              Lost &amp; Found
            </span>
          </>
        )}
      </div>

      <nav aria-label="Main" className={`mt-6 space-y-0.5 ${collapsed ? "px-2" : "px-2.5"}`}>
        {NAV.map((item) => {
          const active = item.key === activeKey;
          const badge =
            item.key === "messages"
              ? unreadMessages
              : item.key === "notifications"
                ? unreadNotifications
                : 0;
          const className = `relative flex items-center gap-3 rounded-md py-2.5 text-[14.5px] transition focus:outline-none focus-visible:ring-2 focus-visible:ring-paper/70 ${collapsed ? "justify-center px-0" : "px-2.5"
            } ${active
              ? "bg-paper/15 font-medium text-paper"
              : "text-paper/80 hover:bg-paper/10 hover:text-paper"
            }`;
          const content = (
            <>
              <NavIcon name={item.key} />
              {!collapsed && <span className="truncate">{item.label}</span>}
              {badge > 0 &&
                (collapsed ? (
                  <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-paper" />
                ) : (
                  <span className="ml-auto flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-paper px-1 text-[11px] font-semibold text-red-deep">
                    {badge > 9 ? "9+" : badge}
                  </span>
                ))}
            </>
          );

          // My Finds / My Losts narrow the board itself, so they filter the
          // results in place instead of opening a separate page.
          if (item.key === "finds" || item.key === "losts") {
            const nextKind = item.key === "finds" ? "found" : "lost";
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => {
                  toggleBoardScope(nextKind);
                  if (pathname !== "/") router.push("/");
                  onNavigate?.();
                }}
                title={collapsed ? item.label : undefined}
                aria-label={collapsed ? item.label : undefined}
                className={`${className} w-full text-left`}
              >
                {content}
              </button>
            );
          }

          // Messages and Notifications are windows over the page, so their
          // entries open them in place instead of navigating away from the board.
          if (item.key === "messages" || item.key === "notifications") {
            const openWindow = item.key === "messages" ? onOpenMessages : onOpenNotifications;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => {
                  openWindow();
                  onNavigate?.();
                }}
                title={collapsed ? item.label : undefined}
                aria-label={collapsed ? item.label : undefined}
                className={`${className} w-full text-left`}
              >
                {content}
              </button>
            );
          }

          return (
            <Link
              key={item.key}
              href={item.href}
              onClick={() => {
                if (item.key === "browse") setBoardScope({ mine: false, kind: "" });
                onNavigate?.();
              }}
              title={collapsed ? item.label : undefined}
              aria-current={active ? "page" : undefined}
              aria-label={collapsed ? item.label : undefined}
              className={className}
            >
              {content}
            </Link>
          );
        })}
      </nav>

      <div className="mt-auto border-t border-paper/15 bg-black/10 p-2">
        <div ref={menuRef} className="relative">
          <div className={`flex items-center gap-2 rounded-lg p-1 ${collapsed ? "flex-col" : ""}`}>
            {user?.image ? (
              <span className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full ring-1 ring-paper/50">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={user.image}
                  alt=""
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
              </span>
            ) : user ? (
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-paper/90 text-[13px] font-semibold text-red-deep ring-1 ring-paper/50">
                {initials}
              </span>
            ) : (
              <button
                type="button"
                onClick={() => void signIn()}
                aria-label="Sign in with Google"
                title={collapsed ? "Sign in" : undefined}
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-paper/20 text-paper ring-1 ring-paper/40 transition hover:bg-paper/30 focus:outline-none focus-visible:ring-2 focus-visible:ring-paper/70"
              >
                <PersonIcon />
              </button>
            )}

            {!collapsed && (
              <div className="min-w-0 flex-1">
                <p className="truncate text-[13px] font-medium text-paper">{displayName}</p>
                <p className="truncate text-[11px] text-paper/60">{subLabel}</p>
              </div>
            )}

            <button
              type="button"
              onClick={() => {
                if (collapsed) {
                  setOpenMenuOnExpand(true);
                  onToggle();
                  return;
                }
                setMenuOpen((open) => !open);
              }}
              aria-label={collapsed ? "Expand sidebar" : "Account menu"}
              aria-haspopup={collapsed ? undefined : "menu"}
              aria-expanded={collapsed ? false : menuOpen}
              className="rounded-md p-1.5 text-paper/80 transition hover:bg-paper/10 hover:text-paper focus:outline-none focus-visible:ring-2 focus-visible:ring-paper/70"
            >
              <GearIcon />
            </button>
          </div>

          {menuOpen && !collapsed && (
            <div
              role="menu"
              className="absolute bottom-full left-1 z-30 mb-2 w-44 overflow-hidden rounded-lg border border-olive/15 bg-paper p-1 text-ink/85 shadow-xl"
            >
              {user ? (
                <button
                  role="menuitem"
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    void signOut();
                  }}
                  className="block w-full rounded px-2 py-1.5 text-left text-[13px] font-medium text-red-700 hover:bg-red-50"
                >
                  Sign out
                </button>
              ) : (
                <button
                  role="menuitem"
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    void signIn();
                  }}
                  className="block w-full rounded px-2 py-1.5 text-left text-[13px] font-medium text-ink/85 hover:bg-cream"
                >
                  Sign in with Google
                </button>
              )}
              {user?.email && (
                <p className="truncate border-t border-olive/10 px-2 pb-1 pt-1.5 text-[11px] text-ink/40">
                  {user.email}
                </p>
              )}
            </div>
          )}
        </div>
      </div>
    </aside>
  );
}
