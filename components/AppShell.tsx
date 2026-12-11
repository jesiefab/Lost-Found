"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import type { ReactNode } from "react";
import { openItemWindow } from "@/lib/itemWindow";
import ItemWindowHost from "./ItemWindowHost";
import MessagesWindow from "./MessagesWindow";
import NotificationsWindow from "./NotificationsWindow";
import Sidebar from "./Sidebar";
import { setSidebarCollapsed } from "@/lib/sidebarState";

const STORAGE_KEY = "laf:sidebar-collapsed";

export default function AppShell({ children }: { children: ReactNode }) {
  const [collapsed, setCollapsed] = useState(false);
  const [messagesOpen, setMessagesOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);

  // Follow the stored choice; with none, expand on wide screens and collapse on phones.
  useEffect(() => {
    try {
      const stored = window.localStorage.getItem(STORAGE_KEY);
      if (stored === "true" || stored === "false") {
        setCollapsed(stored === "true");
        return;
      }
    } catch {
      // storage can be blocked; fall through to the viewport default
    }
    setCollapsed(!window.matchMedia("(min-width: 768px)").matches);
  }, []);

  // The board reads this value, so a collapsed rail gives it one more column.
  useEffect(() => {
    setSidebarCollapsed(collapsed);
  }, [collapsed]);

  const toggle = useCallback(() => {
    setCollapsed((previous) => {
      const next = !previous;
      try {
        window.localStorage.setItem(STORAGE_KEY, String(next));
      } catch {
        // the rail still collapses for this page load
      }
      return next;
    });
  }, []);

  const closeOnSmallScreen = useCallback(() => {
    if (window.matchMedia("(min-width: 768px)").matches) return;
    setCollapsed(true);
  }, []);

  return (
    <div className="min-h-full">
      <Suspense fallback={null}>
        <Sidebar
          collapsed={collapsed}
          onToggle={toggle}
          onNavigate={closeOnSmallScreen}
          onOpenMessages={() => setMessagesOpen(true)}
          onOpenNotifications={() => setNotificationsOpen(true)}
        />
      </Suspense>

      {!collapsed && (
        <button
          type="button"
          tabIndex={-1}
          aria-label="Close sidebar"
          onClick={() => setCollapsed(true)}
          className="fixed inset-0 z-40 bg-olive-deep/40 md:hidden"
        />
      )}

      <div
        className={`min-h-full pl-16 transition-[padding-left] duration-200 ease-out ${
          collapsed ? "md:pl-16" : "md:pl-60"
        }`}
      >
        {children}
      </div>

      {messagesOpen && (
        <MessagesWindow
          onClose={() => setMessagesOpen(false)}
          onOpenReport={(itemId) => {
            setMessagesOpen(false);
            openItemWindow(itemId);
          }}
        />
      )}

      {notificationsOpen && (
        <NotificationsWindow
          onClose={() => setNotificationsOpen(false)}
          onOpenMessages={() => {
            setNotificationsOpen(false);
            setMessagesOpen(true);
          }}
        />
      )}

      {/* One report window for every page, so a click never leaves the page. */}
      <ItemWindowHost />
    </div>
  );
}
