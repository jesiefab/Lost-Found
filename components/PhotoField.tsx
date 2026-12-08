"use client";

import { useRef, useState } from "react";

const MAX_UPLOAD_BYTES = 20 * 1024 * 1024;
const MAX_EDGE = 1400;

/** Shrink in the browser so a phone photo does not travel as-is. */
async function toJpegDataUrl(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, MAX_EDGE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const context = canvas.getContext("2d");
  if (!context) throw new Error("this browser cannot read that image");
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return canvas.toDataURL("image/jpeg", 0.82);
}

type Props = {
  /** The photo to show: a freshly picked data URL, or an existing photo's URL. */
  value: string | null;
  onChange: (value: string | null) => void;
  onError: (message: string) => void;
};

/** One drop zone, shared by the report and update dialogs. */
export default function PhotoField({ value, onChange, onError }: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);

  async function choose(file: File | undefined) {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      onError("attach an image file (PNG, JPEG or WebP)");
      return;
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      onError("that image is larger than 20 MB");
      return;
    }
    try {
      onChange(await toJpegDataUrl(file));
    } catch (error) {
      onError((error as Error).message);
    }
  }

  return (
    <div className="block text-xs font-medium text-slate-600">
      photo (optional)
      <label
        onDragOver={(event) => {
          event.preventDefault();
          setDragging(true);
        }}
        onDragLeave={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDragging(false);
        }}
        onDrop={(event) => {
          event.preventDefault();
          setDragging(false);
          void choose(event.dataTransfer.files?.[0]);
        }}
        className={
          "mt-1 flex cursor-pointer items-center gap-3 rounded-lg border border-dashed px-3 py-2.5 transition-colors " +
          (dragging
            ? "border-slate-500 bg-slate-100"
            : "border-slate-300 bg-slate-50 hover:border-slate-400 hover:bg-white")
        }
      >
        {value ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={value}
            alt="Selected photo"
            className="h-14 w-14 shrink-0 rounded border border-slate-200 object-cover"
          />
        ) : (
          <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded border border-slate-200 bg-white text-lg text-slate-400">
            +
          </span>
        )}
        <span className="min-w-0 flex-1 text-[11px] font-normal leading-snug text-slate-500">
          {value
            ? "drag another image here to replace it, or click to choose"
            : "drag and drop an image here, or click to choose (PNG, JPEG or WebP)"}
        </span>
        <input
          ref={inputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          className="sr-only"
          onChange={(event) => {
            void choose(event.target.files?.[0]);
            event.target.value = "";
          }}
        />
      </label>
      {value && (
        <button
          type="button"
          onClick={() => {
            onChange(null);
            if (inputRef.current) inputRef.current.value = "";
          }}
          className="mt-1 rounded border border-slate-300 px-2 py-0.5 text-xs font-normal text-slate-600 hover:bg-slate-100"
        >
          remove photo
        </button>
      )}
    </div>
  );
}
