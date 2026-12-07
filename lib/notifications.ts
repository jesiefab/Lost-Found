/**
 * Notification fixtures and filtering, shared by the bell menu and the full
 * notifications view so both stay on the same list.
 */

export type NotificationKind = "match" | "message" | "claim" | "returned" | "update";

export type Notification = {
  id: string;
  kind: NotificationKind;
  title: string;
  body: string;
  time: string;
  day: "Today" | "Yesterday" | "Earlier";
  unread: boolean;
  /** Sort key (ms since epoch); newest notices are listed first. */
  at?: number;
  /** The post this notice is about, so opening it can show that post. */
  itemId?: number | null;
};

/**
 * Notifications start empty: an account's bell shows what happened to that
 * account, so a fresh sign-in has nothing seeded into it.
 */
export const SEED_NOTIFICATIONS: Notification[] = [];

export const NOTIFICATION_TABS = [
  { id: "all", label: "All" },
  { id: "unread", label: "Unread" },
  { id: "matches", label: "Matches" },
  { id: "messages", label: "Messages" },
  { id: "updates", label: "Updates" },
] as const;

export type NotificationTabId = (typeof NOTIFICATION_TABS)[number]["id"];

export function inNotificationTab(note: Notification, tab: NotificationTabId): boolean {
  switch (tab) {
    case "all":
      return true;
    case "unread":
      return note.unread;
    case "matches":
      return note.kind === "match" || note.kind === "claim";
    case "messages":
      return note.kind === "message";
    case "updates":
      return note.kind === "returned" || note.kind === "update";
  }
}

export function notificationCounts(notes: Notification[]): Record<string, number> {
  const result: Record<string, number> = {};
  for (const tab of NOTIFICATION_TABS) {
    result[tab.id] = notes.filter((note) => inNotificationTab(note, tab.id)).length;
  }
  return result;
}
