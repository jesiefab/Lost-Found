"use client";

import { useEffect, useRef, useState } from "react";
import type { Suggestion } from "@/lib/dsa/types";

type Props = {
  query: string;
  onQuery: (value: string) => void;
  onSearch?: () => void;
  suggestions: Suggestion[];
  suggestionNote: string;
  onPickSuggestion: (term: string) => void;
  kind: string;
  onKind: (value: string) => void;
  category: string;
  onCategory: (value: string) => void;
  status: string;
  onStatus: (value: string) => void;
  from: string;
  onFrom: (value: string) => void;
  sort: string;
  onSort: (value: string) => void;
};

const KINDS = ["lost", "found"] as const;
const CATEGORIES = ["Things", "Electronics", "ID", "Other"] as const;
const STATUSES = ["open", "returned"] as const;

export default function SearchBar({
  query,
  onQuery,
  onSearch,
  suggestions,
  suggestionNote,
  onPickSuggestion,
  kind,
  onKind,
  category,
  onCategory,
  status,
  onStatus,
  from,
  onFrom,
  sort,
  onSort,
}: Props) {
  const [open, setOpen] = useState(false);
  const [suggestOpen, setSuggestOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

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

  const showSuggestions = suggestOpen && !open && query.trim().length >= 2;

  return (
    <div ref={containerRef} className="relative flex flex-wrap items-center gap-2">
      <label className="sr-only" htmlFor="search">
        Search
      </label>
      {/* The suggestions hang off the input's own box, so they match its width
          and not the wider row that also holds the Filters button. */}
      <div className="relative min-w-[12rem] flex-1">
        <button
          type="button"
          onClick={() => onSearch?.()}
          aria-label="Search"
          className="absolute right-1 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-md border border-olive/30 bg-paper/90 opacity-90 shadow-sm transition hover:opacity-100 focus:outline-none focus:ring-2 focus:ring-olive/30"
        >
          <img
            src="/magnifying-glass.svg"
            alt=""
            aria-hidden="true"
            className="h-5 w-5 rotate-12"
          />
        </button>
        <input
          id="search"
          type="search"
          autoComplete="off"
          placeholder="payong, carved handle, cellphone…"
          className="field w-full pr-12"
          value={query}
          onChange={(event) => {
            onQuery(event.target.value);
            setSuggestOpen(true);
          }}
          onFocus={() => setSuggestOpen(true)}
        />

        {showSuggestions && (
          <div
            id="suggestions-list"
            role="listbox"
            aria-label="Search suggestions"
            className="absolute left-0 right-0 top-full z-30 mt-2 overflow-hidden rounded-lg border border-olive/25 bg-paper py-1 shadow-lg"
          >
            {suggestions.length === 0 ? (
              <p className="px-4 py-2.5 text-sm text-ink/55">
                {suggestionNote || "no terms under that prefix"}
              </p>
            ) : (
              <div className="max-h-72 overflow-y-auto">
                {suggestions.map((suggestion) => {
                  const typed = query.trim();
                  const matches = suggestion.term.toLowerCase().startsWith(typed.toLowerCase());
                  return (
                    <button
                      key={suggestion.term}
                      type="button"
                      role="option"
                      aria-selected={false}
                      onClick={() => {
                        setSuggestOpen(false);
                        onPickSuggestion(suggestion.term);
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
        className="field shrink-0"
        aria-expanded={open}
        aria-controls="filters-panel"
      >
        Filters {open ? "▲" : "▼"}
      </button>

      {open && (
        <div
          id="filters-panel"
          className="absolute left-0 top-full z-20 mt-2 flex flex-wrap items-center gap-2 rounded-lg border border-olive/25 bg-paper px-2.5 p-3 shadow-lg"
        >
          <label className="sr-only" htmlFor="kind">
            Kind
          </label>
          <select
            id="kind"
            className="field"
            value={kind}
            onChange={(event) => onKind(event.target.value)}
          >
            <option value="">lost or found</option>
            {KINDS.map((value) => (
              <option key={value} value={value}>
                {value}
              </option>
            ))}
          </select>

          <label className="sr-only" htmlFor="category">
            Category
          </label>
          <select
            id="category"
            className="field"
            value={category}
            onChange={(event) => onCategory(event.target.value)}
          >
            <option value="">any category</option>
            {CATEGORIES.map((value) => (
              <option key={value} value={value}>
                {value}
              </option>
            ))}
          </select>

          <label className="sr-only" htmlFor="status">
            Status
          </label>
          <select
            id="status"
            className="field"
            value={status}
            onChange={(event) => onStatus(event.target.value)}
          >
            <option value="">any status</option>
            {STATUSES.map((value) => (
              <option key={value} value={value}>
                {value}
              </option>
            ))}
          </select>

          <div className="flex items-center gap-2">
            <label className="sr-only" htmlFor="from">
              From date
            </label>
            <div className="flex items-center gap-1">
              <input
                id="from"
                type="date"
                className="field"
                    value={from}
                onChange={(event) => onFrom(event.target.value)}
              />
              {from ? (
                <button
                  type="button"
                  onClick={() => onFrom("")}
                  className="rounded px-1 text-[11px] font-medium text-brick hover:bg-cream"
                >
                  clear
                </button>
              ) : null}
            </div>
          </div>

          <label className="sr-only" htmlFor="sort">
            Sort
          </label>
          <select
            id="sort"
            className="field"
            value={sort}
            onChange={(event) => onSort(event.target.value)}
          >
            <option value="newest">newest first</option>
            <option value="oldest">oldest first</option>
          </select>
        </div>
      )}
    </div>
  );
}
