"use client";

import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
} from "react";
import { CATEGORY_OPTIONS, DEFAULT_CATEGORY } from "@/lib/categories";
import DateField from "@/components/DateField";

export type ReportValues = {
  kind: string;
  category: string;
  title: string;
  description: string;
  location: string;
  date_iso: string;
  reporter: string;
  tags: string[];
  /** A data URL produced in the browser, or an empty string. */
  image: string;
};

type Props = {
  open: boolean;
  onClose: () => void;
  onSubmit: (values: ReportValues) => Promise<void>;
  /** The signed-in Google account, prefilled as the reporter. */
  reporterName?: string;
};

const MAX_SIDE = 900;
const MAX_FILE_BYTES = 12 * 1024 * 1024;

/** Today on the user's own calendar, since the date field is local, not UTC. */
function localToday(): string {
  const now = new Date();
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

/**
 * Phones hand over 4–8 MB photos; the board only needs a thumbnail-sized
 * proof, so the picture is drawn into a canvas and re-encoded before it is
 * ever sent. Nothing is uploaded from the file input itself.
 */
function shrink(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      const scale = Math.min(1, MAX_SIDE / Math.max(image.width, image.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(image.width * scale));
      canvas.height = Math.max(1, Math.round(image.height * scale));
      const context = canvas.getContext("2d");
      if (!context) {
        URL.revokeObjectURL(url);
        reject(new Error("canvas unavailable"));
        return;
      }
      context.fillStyle = "#ffffff";
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);
      resolve(canvas.toDataURL("image/jpeg", 0.72));
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("unreadable image"));
    };
    image.src = url;
  });
}

export default function ReportDialog({ open, onClose, onSubmit, reporterName }: Props) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const titleRef = useRef<HTMLInputElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [image, setImage] = useState("");
  const [imageName, setImageName] = useState("");
  const [imageError, setImageError] = useState("");
  const [date, setDate] = useState(localToday);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open) {
      setError("");
      setImage("");
      setImageName("");
      setImageError("");
      formRef.current?.reset();
      setDate(localToday());
      if (!dialog.open) dialog.showModal();
      titleRef.current?.focus();
    } else if (dialog.open) {
      dialog.close();
    }
  }, [open]);

  async function attachFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    setImageError("");
    if (!file.type.startsWith("image/")) {
      setImageError("that file is not an image");
      event.target.value = "";
      return;
    }
    if (file.size > MAX_FILE_BYTES) {
      setImageError("pick an image under 12 MB");
      event.target.value = "";
      return;
    }
    try {
      setImage(await shrink(file));
      setImageName(file.name);
    } catch {
      setImageError("could not read that image — try another file");
      event.target.value = "";
    }
  }

  function removeImage() {
    setImage("");
    setImageName("");
    setImageError("");
    if (fileRef.current) fileRef.current.value = "";
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const values: ReportValues = {
      kind: String(data.get("kind") ?? "lost"),
      category: String(data.get("category") ?? DEFAULT_CATEGORY),
      title: String(data.get("title") ?? ""),
      description: String(data.get("description") ?? ""),
      location: String(data.get("location") ?? ""),
      date_iso: String(data.get("date_iso") ?? ""),
      reporter: String(data.get("reporter") ?? ""),
      tags: String(data.get("tags") ?? "")
        .split(",")
        .map((tag) => tag.trim())
        .filter(Boolean),
      image,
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
      className="w-full max-w-lg rounded-xl border border-black/10 bg-[#fdfbf3] p-0 shadow-2xl backdrop:bg-slate-900/50"
    >
      <form ref={formRef} onSubmit={handleSubmit} className="space-y-3 p-5">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold text-[#6b1414]">Report an item</h2>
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
            <select name="category" className="field mt-1 w-full" defaultValue={DEFAULT_CATEGORY}>
              {CATEGORY_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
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

        <div className="block text-xs font-medium text-slate-600">
          photo (optional)
          <div className="mt-1 flex flex-wrap items-center gap-2">
            <label className="cursor-pointer rounded-md border border-dashed border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50">
              {image ? "change photo" : "attach image"}
              <input
                ref={fileRef}
                type="file"
                accept="image/*"
                onChange={attachFile}
                className="sr-only"
              />
            </label>
            {image ? (
              <>
                <img
                  src={image}
                  alt="the photo you attached"
                  className="h-10 w-10 rounded border border-black/10 object-cover"
                />
                <span className="max-w-[10rem] truncate text-[11px] font-normal text-slate-500">
                  {imageName}
                </span>
                <button
                  type="button"
                  onClick={removeImage}
                  className="text-[11px] font-medium text-slate-600 underline hover:text-slate-900"
                >
                  remove
                </button>
              </>
            ) : null}
          </div>
          {imageError && <p className="mt-1 text-[11px] font-normal text-red-700">{imageError}</p>}
        </div>

        <div className="grid grid-cols-2 gap-3">
          <label className="block text-xs font-medium text-slate-600">
            location
            <input
              name="location"
              className="field mt-1 w-full"
              placeholder="covered court, bench 3"
            />
          </label>
          <div className="block text-xs font-medium text-slate-600">
            date
            <input type="hidden" name="date_iso" value={date} />
            <DateField
              label="Date"
              value={date}
              onChange={setDate}
              clearable={false}
              className="mt-1"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <label className="block text-xs font-medium text-slate-600">
            reporter
            <input
              name="reporter"
              defaultValue={reporterName ?? ""}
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
            className="rounded-md bg-[#5d1414] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#4a0f0f] disabled:opacity-60"
          >
            {busy ? "reporting…" : "Report item"}
          </button>
        </div>
      </form>
    </dialog>
  );
}
