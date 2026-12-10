"use client";

import { useEffect, useRef, useState } from "react";

type Props = {
  query: string;
  onQuery: (value: string) => void;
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
const STATUSES = ["open", "claimed", "returned"] as const;

export default function SearchBar({
  query,
  onQuery,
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
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const handler = (event: MouseEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [open]);

  return (
    <div ref={containerRef} className="relative flex flex-wrap items-center gap-2">
      <label className="sr-only" htmlFor="search">
        Search
      </label>
      <input
        id="search"
        type="search"
        autoComplete="off"
        placeholder="payong, carved handle, cellphone…"
        className="field w-full max-w-md"
        value={query}
        onChange={(event) => onQuery(event.target.value)}
      />

      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        className="field"
        aria-expanded={open}
        aria-controls="filters-panel"
      >
        Filters {open ? "▲" : "▼"}
      </button>

      {open && (
        <div
          id="filters-panel"
          className="absolute left-0 top-full z-20 mt-2 flex flex-wrap items-center gap-2 rounded-lg border bg px-2.5 p-3 shadow-lg"
          style={{
            background: "#fbf8ee",
            borderColor: "#d9d2bf",
          }}
        >
          <label className="sr-only" htmlFor="kind">
            Kind
          </label>
          <select
            id="kind"
            className="field"
            style={{ background: "#fff", color: "#39462b" }}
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
            style={{ background: "#fff", color: "#39462b" }}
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
            style={{ background: "#fff", color: "#39462b" }}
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
                style={{ background: "#fff", color: "#39462b" }}
                value={from}
                onChange={(event) => onFrom(event.target.value)}
              />
              {from ? (
                <button
                  type="button"
                  onClick={() => onFrom("")}
                  className="rounded px-1 text-[11px] text-[#b3212f] hover:bg-[#f1ebdc]"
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
            style={{ background: "#fff", color: "#39462b" }}
            value={sort}
            onChange={(event) => onSort(event.target.value)}
          >
            <option value="newest">newest first</option>
            <option value="oldest">oldest first</option>
          </select>

          <button
            type="button"
            onClick={() => setOpen(false)}
            className="ml-auto rounded-md border px-3 py-1.5 text-xs font-semibold text-[#3c482c] transition hover:bg-[#f1ebdc]"
            style={{
              background: "#fbf8ee",
              borderColor: "#d9d2bf",
              color: "#3c482c",
            }}
          >
            Apply filters
          </button>
        </div>
      )}
    </div>
  );
}
