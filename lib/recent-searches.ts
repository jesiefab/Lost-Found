/** The visitor's own recent searches, kept in this browser only. */

const KEY = "lf-recent-searches";
const LIMIT = 6;
const MIN_LENGTH = 2;

export function readRecentSearches(): string[] {
  if (typeof window === "undefined") return [];
  try {
    const parsed = JSON.parse(window.localStorage.getItem(KEY) ?? "[]");
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((entry): entry is string => typeof entry === "string").slice(0, LIMIT);
  } catch {
    return [];
  }
}

/** Adds one search and returns the new list (newest first, no duplicates). */
export function rememberSearch(text: string): string[] {
  const term = text.trim().replace(/\s+/g, " ");
  const current = readRecentSearches();
  if (term.length < MIN_LENGTH) return current;
  const next = [term, ...current.filter((entry) => entry.toLowerCase() !== term.toLowerCase())].slice(
    0,
    LIMIT,
  );
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(KEY, JSON.stringify(next));
    } catch {
      // Private mode or a full quota: the chips just stay for this page load.
    }
  }
  return next;
}
