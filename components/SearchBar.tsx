"use client";

import { useEffect, useId, useRef, useState } from "react";
import {
  getBoardSearch,
  setBoardSearch,
  subscribeBoardSearch,
  type BoardSearch,
} from "@/lib/boardSearch";
import type { Suggestion } from "@/lib/dsa/types";

type Props = {
  variant?: "board" | "landing";
  onSearchAction?: () => void;
};

const KINDS = ["lost", "found"] as const;
const CATEGORIES = ["Things", "Electronics", "ID", "Other"] as const;
const STATUSES = ["open", "returned"] as const;
const SUGGEST_DEBOUNCE_MS = 150;

export default function SearchBar({ variant = "board", onSearchAction }: Props) {
  const [search, setSearch] = useState<BoardSearch>(getBoardSearch);
  const [open, setOpen] = useState(false);
  const [suggestOpen, setSuggestOpen] = useState(false);
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  const [suggestionNote, setSuggestionNote] = useState("type to see suggestions");
  const containerRef = useRef<HTMLDivElement>(null);
  const id = useId();

  const searchId = `${id}-search`;
  const suggestionsId = `${id}-suggestions`;
  const filtersId = `${id}-filters`;

  useEffect(() => subscribeBoardSearch(setSearch), []);

  // Clicking outside closes the suggestions and the filter panel.
  useEffect(() => {
    if (!open && !suggestOpen) return;
    const handler = (event: MouseEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) {
        setOpen(false);
        setSuggestOpen(false);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [open, suggestOpen]);

  // Suggestions follow the typed prefix, the same way the board search does.
  useEffect(() => {
    const token = (search.query.trim().split(/\s+/)[0] ?? "").toLowerCase();
    if (token.length < 2) {
      setSuggestions([]);
      setSuggestionNote("type to see suggestions");
      return;
    }
    let cancelled = false;
    const timer = window.setTimeout(() => {
      fetch(`/api/suggest?prefix=${encodeURIComponent(token.slice(0, 16))}`)
        .then((response) => {
          if (!response.ok) throw new Error("suggest failed");
          return response.json() as Promise<{ suggestions?: Suggestion[] }>;
        })
        .then((data) => {
          if (cancelled) return;
          const next = data.suggestions ?? [];
          setSuggestions(next);
          setSuggestionNote(next.length ? "" : "no terms under that prefix");
        })
        .catch(() => {
          if (cancelled) return;
          setSuggestions([]);
          setSuggestionNote("suggestions unavailable");
        });
    }, SUGGEST_DEBOUNCE_MS);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [search.query]);

  const apply = (patch: Partial<BoardSearch>) => {
    setBoardSearch(patch);
  };

  const submit = () => {
    setOpen(false);
    setSuggestOpen(false);
    if (variant === "landing") onSearchAction?.();
  };

  const showSuggestions = suggestOpen && !open && search.query.trim().length >= 2;
  const typed = search.query.trim();

  return (
    <div
      ref={containerRef}
      className={variant === "landing" ? "landing-search" : "relative"}
    >
      <div role="search" className="flex w-full flex-wrap items-center gap-2">
        <label className="sr-only" htmlFor={searchId}>
          Search lost and found items
        </label>
        {/* The suggestions hang off the input's own box, so they match its width
            and not the wider row that also holds the Filters button. */}
        <div className="relative min-w-[12rem] flex-1">
          <input
            id={searchId}
            type="search"
            autoComplete="off"
            placeholder="payong, carved handle, cellphone…"
            className="search-control w-full"
            value={search.query}
            onChange={(event) => {
              apply({ query: event.target.value });
              setSuggestOpen(true);
              setOpen(false);
            }}
            onFocus={() => {
              if (search.query.trim().length >= 2) setSuggestOpen(true);
            }}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                submit();
              } else if (event.key === "Escape") {
                setSuggestOpen(false);
                setOpen(false);
              }
            }}
            aria-controls={showSuggestions ? suggestionsId : undefined}
          />

          {showSuggestions && (
            <div
              id={suggestionsId}
              role="listbox"
              aria-label="Search suggestions"
              className="absolute left-0 right-0 top-full z-30 mt-2 overflow-hidden rounded-lg border border-olive/25 bg-paper py-1 text-ink shadow-lg"
            >
              {suggestions.length === 0 ? (
                <p className="px-4 py-2.5 text-sm text-ink/55">
                  {suggestionNote || "no terms under that prefix"}
                </p>
              ) : (
                <div className="max-h-72 overflow-y-auto">
                  {suggestions.map((suggestion) => {
                    const matches = suggestion.term
                      .toLowerCase()
                      .startsWith(typed.toLowerCase());
                    return (
                      <button
                        key={suggestion.term}
                        type="button"
                        role="option"
                        aria-selected={false}
                        onClick={() => {
                          apply({ query: suggestion.term });
                          submit();
                        }}
                        className="flex w-full items-center gap-3 px-4 py-2.5 text-left text-sm text-ink transition hover:bg-cream focus:bg-cream focus:outline-none"
                      >
                        <svg
                          viewBox="0 0 20 20"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="1.5"
                          aria-hidden="true"
                          className="h-4 w-4 shrink-0 text-ink/55"
                        >
                          <circle cx="9" cy="9" r="5.5" />
                          <path d="M13.5 13.5 17 17" strokeLinecap="round" />
                        </svg>
                        <span className="min-w-0 flex-1 truncate">
                          {matches ? (
                            <>
                              <span>{suggestion.term.slice(0, typed.length)}</span>
                              <span className="font-bold">
                                {suggestion.term.slice(typed.length)}
                              </span>
                            </>
                          ) : (
                            suggestion.term
                          )}
                        </span>
                        <span className="shrink-0 font-mono text-[10px] tabular-nums text-ink/45">
                          {suggestion.df}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={() => {
            setOpen((value) => !value);
            setSuggestOpen(false);
          }}
          className="search-control search-control-button shrink-0"
          aria-expanded={open}
          aria-controls={filtersId}
        >
          Filters {open ? "▲" : "▼"}
        </button>

        {open && (
          <div
            id={filtersId}
            className="absolute left-0 top-full z-20 mt-2 flex flex-wrap items-center gap-2 rounded-lg border border-olive/25 bg-paper p-3 text-ink shadow-lg"
          >
            <label className="sr-only" htmlFor={`${id}-kind`}>
              Kind
            </label>
            <select
              id={`${id}-kind`}
              className="search-control"
              value={search.kind}
              onChange={(event) => apply({ kind: event.target.value })}
            >
              <option value="">lost or found</option>
              {KINDS.map((value) => (
                <option key={value} value={value}>
                  {value}
                </option>
              ))}
            </select>

            <label className="sr-only" htmlFor={`${id}-category`}>
              Category
            </label>
            <select
              id={`${id}-category`}
              className="search-control"
              value={search.category}
              onChange={(event) => apply({ category: event.target.value })}
            >
              <option value="">any category</option>
              {CATEGORIES.map((value) => (
                <option key={value} value={value}>
                  {value}
                </option>
              ))}
            </select>

            <label className="sr-only" htmlFor={`${id}-status`}>
              Status
            </label>
            <select
              id={`${id}-status`}
              className="search-control"
              value={search.status}
              onChange={(event) => apply({ status: event.target.value })}
            >
              <option value="">any status</option>
              {STATUSES.map((value) => (
                <option key={value} value={value}>
                  {value}
                </option>
              ))}
            </select>

            <div className="flex items-center gap-1">
              <label className="sr-only" htmlFor={`${id}-from`}>
                From date
              </label>
              <input
                id={`${id}-from`}
                type="date"
                className="search-control"
                value={search.from}
                onChange={(event) => apply({ from: event.target.value })}
              />
              {search.from ? (
                <button
                  type="button"
                  onClick={() => apply({ from: "" })}
                  className="rounded px-1 text-[11px] font-medium text-brick hover:bg-cream"
                >
                  clear
                </button>
              ) : null}
            </div>

            <label className="sr-only" htmlFor={`${id}-sort`}>
              Sort
            </label>
            <select
              id={`${id}-sort`}
              className="search-control"
              value={search.sort}
              onChange={(event) => apply({ sort: event.target.value })}
            >
              <option value="newest">newest first</option>
              <option value="oldest">oldest first</option>
            </select>
          </div>
        )}
      </div>
    </div>
  );
}
