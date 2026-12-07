"use client";

import { useEffect, useMemo, useRef, useState } from "react";

type Props = {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  label: string;
  placeholder?: string;
  className?: string;
  /** Hide the "clear" footer action for dates that must be filled in. */
  clearable?: boolean;
};

const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];
const WEEKDAYS = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];
/** w-[16.5rem] on the panel, in px, for the edge check. */
const PANEL_WIDTH = 264;

function iso(year: number, month: number, day: number): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${year}-${pad(month + 1)}-${pad(day)}`;
}

/** Local calendar date, not the UTC one — "today" must match the user's clock. */
function todayIso(): string {
  const now = new Date();
  return iso(now.getFullYear(), now.getMonth(), now.getDate());
}

function parseIsoDate(value: string): { year: number; month: number; day: number } | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const day = Number(match[3]);
  if (month < 0 || month > 11 || day < 1 || day > 31) return null;
  return { year, month, day };
}

export default function DateField({
  id,
  value,
  onChange,
  label,
  placeholder = "mm/dd/yyyy",
  className = "",
  clearable = true,
}: Props) {
  const [open, setOpen] = useState(false);
  const [cursor, setCursor] = useState(() => {
    const parsed = parseIsoDate(value);
    return parsed
      ? { year: parsed.year, month: parsed.month }
      : { year: new Date().getFullYear(), month: new Date().getMonth() };
  });
  const [align, setAlign] = useState<"left" | "right">("left");
  const wrap = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const parsed = parseIsoDate(value);
    if (parsed) setCursor({ year: parsed.year, month: parsed.month });
    // The panel is wider than the field, so near the right edge it opens
    // leftwards instead of hanging off the page.
    const box = wrap.current?.getBoundingClientRect();
    if (box) setAlign(box.left + PANEL_WIDTH > window.innerWidth - 8 ? "right" : "left");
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
    // Only re-read the value when the popover opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const cells = useMemo(() => {
    const first = new Date(cursor.year, cursor.month, 1).getDay();
    const grid: { iso: string; day: number; inside: boolean }[] = [];
    for (let index = 0; index < 42; index += 1) {
      const date = new Date(cursor.year, cursor.month, index - first + 1);
      grid.push({
        iso: iso(date.getFullYear(), date.getMonth(), date.getDate()),
        day: date.getDate(),
        inside: date.getMonth() === cursor.month,
      });
    }
    return grid;
  }, [cursor]);

  const today = todayIso();

  function shift(months: number) {
    setCursor((previous) => {
      const date = new Date(previous.year, previous.month + months, 1);
      return { year: date.getFullYear(), month: date.getMonth() };
    });
  }

  function pick(next: string) {
    onChange(next);
    setOpen(false);
  }

  return (
    <div ref={wrap} className={"relative " + className}>
      <button
        type="button"
        id={id}
        aria-label={label}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen((previous) => !previous)}
        className="field flex w-full items-center justify-between gap-2 text-left"
      >
        <span className="truncate">{value || placeholder}</span>
        <svg
          viewBox="0 0 24 24"
          aria-hidden="true"
          className="h-3.5 w-3.5 shrink-0 text-slate-500"
          fill="none"
          stroke="currentColor"
          strokeWidth={1.8}
          strokeLinecap="round"
        >
          <rect x="3.5" y="5.5" width="17" height="15" rx="2.5" />
          <path d="M8 3.5v3M16 3.5v3M3.5 10h17" />
        </svg>
      </button>

      {open && (
        <div
          role="dialog"
          aria-label={label}
          className={
            "absolute top-[calc(100%+0.35rem)] z-40 w-[16.5rem] rounded-xl border border-black/10 bg-[#fdfbf3] p-3 text-slate-800 shadow-[0_12px_34px_rgba(0,0,0,0.28)] " +
            (align === "right" ? "right-0" : "left-0")
          }
        >
          <div className="flex items-center justify-between">
            <button
              type="button"
              aria-label="Previous month"
              onClick={() => shift(-1)}
              className="rounded-md p-1.5 text-slate-600 transition hover:bg-black/[0.06]"
            >
              <svg
                viewBox="0 0 24 24"
                aria-hidden="true"
                className="h-4 w-4"
                fill="none"
                stroke="currentColor"
                strokeWidth={2.2}
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="m14.5 6-6 6 6 6" />
              </svg>
            </button>
            <span className="text-[13.5px] font-semibold text-[#6b1414]">
              {MONTHS[cursor.month]} {cursor.year}
            </span>
            <button
              type="button"
              aria-label="Next month"
              onClick={() => shift(1)}
              className="rounded-md p-1.5 text-slate-600 transition hover:bg-black/[0.06]"
            >
              <svg
                viewBox="0 0 24 24"
                aria-hidden="true"
                className="h-4 w-4"
                fill="none"
                stroke="currentColor"
                strokeWidth={2.2}
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="m9.5 6 6 6-6 6" />
              </svg>
            </button>
          </div>

          <div className="mt-2 grid grid-cols-7 text-center text-[11px] font-semibold text-slate-500">
            {WEEKDAYS.map((day) => (
              <span key={day} className="py-1">
                {day}
              </span>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-y-0.5 text-center text-[12.5px]">
            {cells.map((cell) => {
              const selected = cell.iso === value;
              const isToday = cell.iso === today;
              return (
                <button
                  key={cell.iso}
                  type="button"
                  aria-label={cell.iso}
                  aria-current={selected ? "date" : undefined}
                  onClick={() => pick(cell.iso)}
                  className={
                    "mx-auto flex h-7 w-7 items-center justify-center rounded-md transition " +
                    (selected
                      ? "bg-[#5d1414] font-semibold text-white hover:bg-[#4a0f0f]"
                      : cell.inside
                        ? "text-slate-700 hover:bg-black/[0.07]"
                        : "text-slate-300 hover:bg-black/[0.04]") +
                    (!selected && isToday ? " ring-1 ring-inset ring-red-900/40" : "")
                  }
                >
                  {cell.day}
                </button>
              );
            })}
          </div>

          <div className="mt-2 flex items-center justify-between border-t border-black/10 pt-2 text-[12px] font-medium">
            {clearable ? (
              <button
                type="button"
                onClick={() => pick("")}
                className="rounded px-1.5 py-0.5 text-slate-600 transition hover:bg-black/[0.06] hover:text-slate-900"
              >
                Clear
              </button>
            ) : (
              <span />
            )}
            <button
              type="button"
              onClick={() => {
                const parsed = parseIsoDate(today);
                if (parsed) setCursor({ year: parsed.year, month: parsed.month });
                pick(today);
              }}
              className="rounded px-1.5 py-0.5 text-[#8d1f1f] transition hover:bg-black/[0.06]"
            >
              Today
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
