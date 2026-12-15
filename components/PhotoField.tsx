"use client";

import { useRef, useState } from "react";
import { MAX_PHOTOS } from "@/lib/dsa/types";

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
  /** The photos to show: freshly picked data URLs, or existing photo URLs. */
  values: string[];
  onChange: (values: string[]) => void;
  onError: (message: string) => void;
};

/** One drop zone, shared by the report and update dialogs. Holds up to five. */
export default function PhotoField({ values, onChange, onError }: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const room = MAX_PHOTOS - values.length;

  async function add(files: FileList | null) {
    const picked = [...(files ?? [])];
    if (!picked.length) return;
    if (room <= 0) {
      onError(`a report can have at most ${MAX_PHOTOS} photos`);
      return;
    }
    if (picked.length > room) {
      onError(
        `only ${room} more photo${room === 1 ? "" : "s"} fit — a report holds at most ${MAX_PHOTOS}`,
      );
    }
    const next = [...values];
    for (const file of picked.slice(0, room)) {
      if (!file.type.startsWith("image/")) {
        onError("attach an image file (PNG, JPEG or WebP)");
        continue;
      }
      if (file.size > MAX_UPLOAD_BYTES) {
        onError("that image is larger than 20 MB");
        continue;
      }
      try {
        next.push(await toJpegDataUrl(file));
        onChange([...next]);
      } catch (error) {
        onError((error as Error).message);
      }
    }
  }

  return (
    <div
      className="block text-xs font-medium text-brick"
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
        void add(event.dataTransfer.files);
      }}
    >
      photos (optional, up to {MAX_PHOTOS})
      <div
        className={
          "mt-1 rounded-lg border border-dashed px-3 py-2.5 transition-colors " +
          (dragging
            ? "border-olive/60 bg-olive/10"
            : "border-olive/30 bg-cream hover:border-olive/45")
        }
      >
        {values.length > 0 && (
          <ul className="flex flex-wrap gap-2">
            {values.map((value, index) => (
              <li key={`${index}-${value.slice(-24)}`} className="relative">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={value}
                  alt={`Selected photo ${index + 1}`}
                  className="h-16 w-16 rounded border border-olive/20 object-cover"
                />
                <button
                  type="button"
                  onClick={() => {
                    onChange(values.filter((_, position) => position !== index));
                  }}
                  aria-label={`Remove photo ${index + 1}`}
                  className="absolute -right-1.5 -top-1.5 flex h-5 w-5 items-center justify-center rounded-full border border-olive/25 bg-paper text-[10px] leading-none text-brick shadow-sm hover:bg-red/10"
                >
                  ✕
                </button>
              </li>
            ))}
          </ul>
        )}

        {room > 0 ? (
          <label
            className={
              "flex cursor-pointer items-center gap-3 rounded " +
              (values.length ? "mt-2" : "")
            }
          >
            <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded border border-olive/20 bg-paper text-lg text-ink/40">
              +
            </span>
            <span className="min-w-0 flex-1 text-[11px] font-normal leading-snug text-ink/60">
              {values.length
                ? `drag more images here, or click to add another (${values.length}/${MAX_PHOTOS})`
                : `drag and drop images here, or click to choose (PNG, JPEG or WebP, up to ${MAX_PHOTOS})`}
            </span>
            <input
              ref={inputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              multiple
              className="sr-only"
              onChange={(event) => {
                void add(event.target.files);
                event.target.value = "";
              }}
            />
          </label>
        ) : (
          <p className="mt-1 text-[11px] font-normal leading-snug text-ink/60">
            {MAX_PHOTOS} of {MAX_PHOTOS} photos — remove one to add another.
          </p>
        )}
      </div>
    </div>
  );
}
