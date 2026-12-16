"use client";

import { useEffect, useRef, useState } from "react";
import {
  getBoardSearch,
  setBoardSearch,
  subscribeBoardSearch,
  type BoardSearch,
} from "@/lib/boardSearch";
import type { Suggestion } from "@/lib/dsa/types";

type Props = {
  onSearchAction: () => void;
};

const KINDS = ["lost", "found"] as const;
const CATEGORIES = ["Things", "Electronics", "ID", "Other"] as const;
const STATUSES = ["open", "claimed", "returned"] as const;
const SUGGEST_DEBOUNCE_MS = 150;

export default function LandingSearch({ onSearchAction }: Props) {
  const [search, setSearch] = useState<BoardSearch>(getBoardSearch);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [suggestOpen, setSuggestOpen] = useState(false);
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  const [suggestionNote, setSuggestionNote] = useState("type to see suggestions");
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => subscribeBoardSearch(setSearch), []);

  // Clicking outside closes the suggestions and the filter panel.
  useEffect(() => {
    if (!filtersOpen && !suggestOpen) return;
    const handler = (event: MouseEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) {
        setFiltersOpen(false);
        setSuggestOpen(false);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [filtersOpen, suggestOpen]);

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
    const next = { ...getBoardSearch(), ...patch };
    setSearch(next);
    setBoardSearch(next);
  };

  const submit = () => {
    setFiltersOpen(false);
    setSuggestOpen(false);
    onSearchAction();
  };

  const showSuggestions = suggestOpen && !filtersOpen && search.query.trim().length >= 2;
  const typed = search.query.trim();

  return (
    <div ref={containerRef} className="landing-search">
      <form
        role="search"
        className="landing-search-row"
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
      >
        <label className="sr-only" htmlFor="landing-search-input">
          Search lost and found items
        </label>
        <div className="landing-search-field">
          <input
            id="landing-search-input"
            type="search"
            autoComplete="off"
            placeholder="payong, carved handle, cellphone..."
            className="landing-search-input"
            value={search.query}
            onChange={(event) => {
              apply({ query: event.target.value });
              setSuggestOpen(true);
              setFiltersOpen(false);
            }}
            onFocus={() => {
              if (search.query.trim().length >= 2) setSuggestOpen(true);
            }}
            onKeyDown={(event) => {
              if (event.key === "Escape") {
                setSuggestOpen(false);
                setFiltersOpen(false);
              }
            }}
          />

          {showSuggestions && (
            <div
              id="landing-suggestions-list"
              role="listbox"
              aria-label="Search suggestions"
              className="landing-suggestions"
            >
              {suggestions.length === 0 ? (
                <p className="landing-suggestions-note">{suggestionNote || "no terms under that prefix"}</p>
              ) : (
                <div className="landing-suggestions-list">
                  {suggestions.map((suggestion) => {
                    const matches = suggestion.term.toLowerCase().startsWith(typed.toLowerCase());
                    return (
                      <button
                        key={suggestion.term}
                        type="button"
                        role="option"
                        aria-selected={false}
                        className="landing-suggestion"
                        onClick={() => {
                          apply({ query: suggestion.term });
                          setSuggestOpen(false);
                          submit();
                        }}
                      >
                        <svg
                          viewBox="0 0 20 20"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="1.5"
                          aria-hidden="true"
                          className="landing-suggestion-icon"
                        >
                          <circle cx="9" cy="9" r="5.5" />
                          <path d="M13.5 13.5 17 17" strokeLinecap="round" />
                        </svg>
                        <span className="landing-suggestion-term">
                          {matches ? (
                            <>
                              <span>{suggestion.term.slice(0, typed.length)}</span>
                              <strong>{suggestion.term.slice(typed.length)}</strong>
                            </>
                          ) : (
                            suggestion.term
                          )}
                        </span>
                        <span className="landing-suggestion-count">{suggestion.df}</span>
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
          className="landing-filters-button"
          aria-expanded={filtersOpen}
          aria-controls="landing-filters-panel"
          onClick={() => {
            setFiltersOpen((value) => !value);
            setSuggestOpen(false);
          }}
        >
          Filters {filtersOpen ? "▲" : "▼"}
        </button>
      </form>

      {filtersOpen && (
        <div id="landing-filters-panel" className="landing-filters-panel">
          <label className="sr-only" htmlFor="landing-kind">
            Kind
          </label>
          <select
            id="landing-kind"
            className="landing-field"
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

          <label className="sr-only" htmlFor="landing-category">
            Category
          </label>
          <select
            id="landing-category"
            className="landing-field"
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

          <label className="sr-only" htmlFor="landing-status">
            Status
          </label>
          <select
            id="landing-status"
            className="landing-field"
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

          <label className="sr-only" htmlFor="landing-from">
            From date
          </label>
          <div className="landing-date-group">
            <input
              id="landing-from"
              type="date"
              className="landing-field"
              value={search.from}
              onChange={(event) => apply({ from: event.target.value })}
            />
            {search.from ? (
              <button
                type="button"
                className="landing-clear-button"
                onClick={() => apply({ from: "" })}
              >
                clear
              </button>
            ) : null}
          </div>

          <label className="sr-only" htmlFor="landing-sort">
            Sort
          </label>
          <select
            id="landing-sort"
            className="landing-field"
            value={search.sort}
            onChange={(event) => apply({ sort: event.target.value })}
          >
            <option value="newest">newest first</option>
            <option value="oldest">oldest first</option>
          </select>

          <button type="button" className="landing-show-button" onClick={submit}>
            Show results
          </button>
        </div>
      )}
    </div>
  );
}
