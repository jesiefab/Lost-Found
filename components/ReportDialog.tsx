"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";

export type ReportValues = {
  kind: string;
  category: string;
  title: string;
  description: string;
  location: string;
  date_iso: string;
  reporter: string;
  tags: string[];
};

type Props = {
  open: boolean;
  onClose: () => void;
  onSubmit: (values: ReportValues) => Promise<void>;
};

const CATEGORIES = ["umbrella", "phone", "id", "bag", "paper", "other"];

export default function ReportDialog({ open, onClose, onSubmit }: Props) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const dateRef = useRef<HTMLInputElement>(null);
  const titleRef = useRef<HTMLInputElement>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open) {
      setError("");
      formRef.current?.reset();
      if (dateRef.current) dateRef.current.value = new Date().toISOString().slice(0, 10);
      if (!dialog.open) dialog.showModal();
      titleRef.current?.focus();
    } else if (dialog.open) {
      dialog.close();
    }
  }, [open]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const values: ReportValues = {
      kind: String(data.get("kind") ?? "lost"),
      category: String(data.get("category") ?? "other"),
      title: String(data.get("title") ?? ""),
      description: String(data.get("description") ?? ""),
      location: String(data.get("location") ?? ""),
      date_iso: String(data.get("date_iso") ?? ""),
      reporter: String(data.get("reporter") ?? ""),
      tags: String(data.get("tags") ?? "")
        .split(",")
        .map((tag) => tag.trim())
        .filter(Boolean),
    };

    setBusy(true);
    setError("");
    try {
      await onSubmit(values);
    } catch (submitError) {
      setError((submitError as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <dialog
      ref={dialogRef}
      onClose={onClose}
      className="w-full max-w-lg rounded-xl border border-slate-200 p-0 shadow-xl backdrop:bg-slate-900/40"
    >
      <form ref={formRef} onSubmit={handleSubmit} className="space-y-3 p-5">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold">Report an item</h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded border border-slate-300 px-2 py-0.5 text-xs text-slate-600 hover:bg-slate-100"
          >
            close
          </button>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <label className="block text-xs font-medium text-slate-600">
            kind
            <select name="kind" className="field mt-1 w-full" defaultValue="lost" required>
              <option value="lost">lost</option>
              <option value="found">found</option>
            </select>
          </label>
          <label className="block text-xs font-medium text-slate-600">
            category
            <select name="category" className="field mt-1 w-full" defaultValue="other">
              {CATEGORIES.map((value) => (
                <option key={value} value={value}>
                  {value}
                </option>
              ))}
            </select>
          </label>
        </div>

        <label className="block text-xs font-medium text-slate-600">
          title
          <input
            ref={titleRef}
            name="title"
            className="field mt-1 w-full"
            maxLength={160}
            required
            placeholder="Black umbrella, wooden handle"
          />
        </label>

        <label className="block text-xs font-medium text-slate-600">
          description
          <textarea
            name="description"
            rows={3}
            className="field mt-1 w-full"
            placeholder="nawala ko payong ko mga mare, naiwan ata sa covered court"
          />
        </label>

        <div className="grid grid-cols-2 gap-3">
          <label className="block text-xs font-medium text-slate-600">
            location
            <input
              name="location"
              className="field mt-1 w-full"
              placeholder="covered court, bench 3"
            />
          </label>
          <label className="block text-xs font-medium text-slate-600">
            date
            <input ref={dateRef} name="date_iso" type="date" className="field mt-1 w-full" required />
          </label>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <label className="block text-xs font-medium text-slate-600">
            reporter
            <input
              name="reporter"
              className="field mt-1 w-full"
              placeholder="your name or handle"
            />
          </label>
          <label className="block text-xs font-medium text-slate-600">
            tags (comma separated)
            <input name="tags" className="field mt-1 w-full" placeholder="urgent, may reward" />
          </label>
        </div>

        {error && (
          <p className="rounded-md bg-red-50 px-2.5 py-1.5 text-xs text-red-800">{error}</p>
        )}

        <div className="flex justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="rounded-md border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
          >
            cancel
          </button>
          <button
            type="submit"
            disabled={busy}
            className="rounded-md bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-700 disabled:opacity-60"
          >
            {busy ? "reporting…" : "Report item"}
          </button>
        </div>
      </form>
    </dialog>
  );
}
