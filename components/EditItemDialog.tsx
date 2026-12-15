"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import type { PublicItem } from "@/lib/dsa/types";
import PhotoField from "./PhotoField";

export type EditValues = {
  kind: string;
  category: string;
  title: string;
  description: string;
  location: string;
  tags: string[];
  status: string;
  /**
   * The photos to keep: fresh data URLs and this report's own photo URLs, in
   * order. Empty removes every photo; undefined leaves the list untouched.
   */
  images?: string[];
};

/** True when both lists hold the same photos in the same order. */
function samePhotos(left: string[], right: string[]): boolean {
  return left.length === right.length && left.every((value, index) => value === right[index]);
}

type Props = {
  open: boolean;
  item: PublicItem | null;
  onClose: () => void;
  onSubmit: (values: EditValues) => Promise<void>;
};

const CATEGORIES = ["Things", "Electronics", "ID", "Other"];
const STATUSES = ["open", "claimed", "returned"];

export default function EditItemDialog({ open, item, onClose, onSubmit }: Props) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const titleRef = useRef<HTMLInputElement>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [photos, setPhotos] = useState<string[]>([]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && item) {
      setError("");
      setPhotos(item.image_urls ?? []);
      if (!dialog.open) dialog.showModal();
      // populate fields
      const form = formRef.current;
      if (form) {
        (form.elements.namedItem("kind") as HTMLSelectElement).value = item.kind;
        (form.elements.namedItem("category") as HTMLSelectElement).value = item.category;
        (form.elements.namedItem("title") as HTMLInputElement).value = item.title;
        (form.elements.namedItem("description") as HTMLTextAreaElement).value = item.description ?? "";
        (form.elements.namedItem("location") as HTMLInputElement).value = item.location ?? "";
        (form.elements.namedItem("tags") as HTMLInputElement).value = (item.tags ?? []).join(", ");
        (form.elements.namedItem("status") as HTMLSelectElement).value = item.status;
      }
      titleRef.current?.focus();
    } else if (dialog.open) {
      dialog.close();
    }
  }, [open, item]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const values: EditValues = {
      kind: String(data.get("kind") ?? "lost"),
      category: String(data.get("category") ?? "other"),
      title: String(data.get("title") ?? ""),
      description: String(data.get("description") ?? ""),
      location: String(data.get("location") ?? ""),
      tags: String(data.get("tags") ?? "")
        .split(",")
        .map((tag) => tag.trim())
        .filter(Boolean),
      status: String(data.get("status") ?? "open"),
      images: samePhotos(photos, item?.image_urls ?? []) ? undefined : photos,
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
      className="w-full max-w-lg rounded-xl border border-olive/15 p-0 shadow-xl backdrop:bg-olive-deep/40"
    >
      <form ref={formRef} onSubmit={handleSubmit} className="space-y-3 p-5">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold">Update item</h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded border border-olive/25 px-2 py-0.5 text-xs text-ink/65 hover:bg-cream"
          >
            close
          </button>
        </div>

        <PhotoField values={photos} onChange={setPhotos} onError={setError} />

        <div className="grid grid-cols-2 gap-3">
          <label className="block text-xs font-medium text-ink/65">
            Type
            <select name="kind" className="field mt-1 w-full" required>
              <option value="lost">Lost</option>
              <option value="found">Found</option>
            </select>
          </label>
          <label className="block text-xs font-medium text-ink/65">
            status
            <select name="status" className="field mt-1 w-full">
              {STATUSES.map((value) => (
                <option key={value} value={value}>
                  {value}
                </option>
              ))}
            </select>
          </label>
        </div>

        <label className="block text-xs font-medium text-ink/65">
          category
          <select name="category" className="field mt-1 w-full">
            {CATEGORIES.map((value) => (
              <option key={value} value={value}>
                {value}
              </option>
            ))}
          </select>
        </label>

        <label className="block text-xs font-medium text-ink/65">
          title
          <input
            ref={titleRef}
            name="title"
            className="field mt-1 w-full"
            maxLength={160}
            required
          />
        </label>

        <label className="block text-xs font-medium text-ink/65">
          description
          <textarea name="description" rows={3} className="field mt-1 w-full" />
        </label>

        <div className="grid grid-cols-2 gap-3">
          <label className="block text-xs font-medium text-ink/65">
            location
            <input name="location" className="field mt-1 w-full" />
          </label>
          <label className="block text-xs font-medium text-ink/65">
            tags (comma separated)
            <input name="tags" className="field mt-1 w-full" />
          </label>
        </div>

        {error && (
          <p className="rounded-md bg-brick/10 px-2.5 py-1.5 text-xs text-red-deep">{error}</p>
        )}

        <div className="flex justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="rounded-md border border-olive/25 px-3 py-1.5 text-xs font-medium text-ink/75 hover:bg-cream"
          >
            cancel
          </button>
          <button
            type="submit"
            disabled={busy}
            className="rounded-md bg-olive-deep px-3 py-1.5 text-xs font-semibold text-paper hover:bg-olive disabled:opacity-60"
          >
            {busy ? "updating…" : "Update"}
          </button>
        </div>
      </form>
    </dialog>
  );
}