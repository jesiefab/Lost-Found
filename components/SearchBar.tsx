"use client";

import { useEffect, useRef, useState } from "react";
import { CATEGORY_OPTIONS as CATEGORIES } from "@/lib/categories";
import { showDiagnostics } from "@/lib/flags";
import DateField from "@/components/DateField";

type Props = {
  query: string;
  onQuery: (value: string) => void;
  category: string;
  onCategory: (value: string) => void;
  status: string;
  onStatus: (value: string) => void;
  from: string;
  onFrom: (value: string) => void;
  to: string;
  onTo: (value: string) => void;
  activeChip: string | null;
  onChip: (value: string) => void;
  /** This visitor's own recent searches, newest first. */
  recent: string[];
  onRecent: (value: string) => void;
};

const CHIPS = [
  { value: "payong", label: "payong", warn: false },
  { value: "payo", label: "payo", warn: false },
  { value: "pa", label: "pa ⚠ worst case", warn: true },
  { value: "carved handle", label: "carved handle", warn: false },
  { value: "cellphone", label: "cellphone", warn: false },
];

const STATUSES = ["open", "claimed", "returned"];

function CheckIcon({ shown }: { shown: boolean }) {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      className={"h-3.5 w-3.5 shrink-0 " + (shown ? "opacity-100" : "opacity-0")}
      fill="none"
      stroke="currentColor"
      strokeWidth={2.6}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M4 12.5 9.5 18 20 6.5" />
    </svg>
  );
}

function CategoryMenu({
  value,
  onChange,
}: {
  value: string;
  onChange: (value: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  const current = CATEGORIES.find((option) => option.value === value);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: MouseEvent) => {
      if (!wrap.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  return (
    <div ref={wrap} className="relative">
      <button
        type="button"
        aria-label={`Category: ${current ? current.label : "any category"}`}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((previous) => !previous)}
        className="field flex w-[11.5rem] items-center justify-between gap-2 text-left"
      >
        <span className="truncate">{current ? current.label : "any category"}</span>
        <svg
          viewBox="0 0 24 24"
          aria-hidden="true"
          className="h-3 w-3 shrink-0 text-slate-500"
          fill="none"
          stroke="currentColor"
          strokeWidth={2.4}
          strokeLinecap="round"
        >
          <path d="m6 9 6 6 6-6" />
        </svg>
      </button>

      {open && (
        <ul
          role="listbox"
          aria-label="Category"
          className="absolute left-0 top-[calc(100%+0.35rem)] z-30 w-[15rem] overflow-hidden rounded-xl border border-black/10 bg-white py-1.5 shadow-[0_10px_30px_rgba(0,0,0,0.18)]"
        >
          {[{ value: "", label: "any category" }, ...CATEGORIES].map((option) => {
            const selected = option.value === value;
            return (
              <li key={option.value || "any"}>
                <button
                  type="button"
                  role="option"
                  aria-selected={selected}
                  onClick={() => {
                    onChange(option.value);
                    setOpen(false);
                  }}
                  className={
                    "flex w-full items-center gap-2.5 px-3 py-2 text-left text-[13.5px] transition " +
                    (selected
                      ? "bg-[#eef2f8] font-semibold text-slate-900"
                      : "text-slate-700 hover:bg-slate-50")
                  }
                >
                  <CheckIcon shown={selected} />
                  <span className="truncate">{option.label}</span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

export default function SearchBar({
  query,
  onQuery,
  category,
  onCategory,
  status,
  onStatus,
  from,
  onFrom,
  to,
  onTo,
  activeChip,
  onChip,
  recent,
  onRecent,
}: Props) {
  return (
    <>
      <div className="flex flex-wrap items-center gap-2.5">
        <label className="sr-only" htmlFor="search">
          Search
        </label>
        <input
          id="search"
          type="search"
          autoComplete="off"
          placeholder="payong, carved handle, cellphone..."
          className="field min-w-0 flex-1 basis-full md:basis-64"
          value={query}
          onChange={(event) => onQuery(event.target.value)}
        />

        <CategoryMenu value={category} onChange={onCategory} />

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

        <label className="sr-only" htmlFor="from">
          From date
        </label>
        <DateField
          id="from"
          label="From date"
          value={from}
          onChange={onFrom}
          className="w-[8.5rem]"
        />

        <label className="sr-only" htmlFor="to">
          To date
        </label>
        <DateField
          id="to"
          label="To date"
          value={to}
          onChange={onTo}
          className="w-[8.5rem]"
        />
      </div>

      {/* What this visitor searched before, under the bar. */}
      {recent.length > 0 && (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-white/60">
            recent
          </span>
          {recent.map((term) => (
            <button
              key={term}
              type="button"
              onClick={() => onRecent(term)}
              className="chip max-w-[12rem]"
              title={`Search for ${term}`}
            >
              <span className="truncate">{term}</span>
            </button>
          ))}
        </div>
      )}

      {/* Demo query chips for development only (NEXT_PUBLIC_SHOW_DIAGNOSTICS). */}
      {showDiagnostics && (
        <div className="mt-3 flex flex-wrap gap-2">
          {CHIPS.map((chip) => (
            <button
              key={chip.value}
              type="button"
              title={chip.warn ? "worst case: matches most of the vocabulary" : undefined}
              onClick={() => onChip(chip.value)}
              className={
                "chip" +
                (chip.warn ? " chip-warn" : "") +
                (activeChip === chip.value ? " chip-active" : "")
              }
            >
              {chip.label}
            </button>
          ))}
        </div>
      )}
    </>
  );
}
