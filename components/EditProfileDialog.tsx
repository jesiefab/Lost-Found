"use client";

import { useEffect, useRef, useState } from "react";
import {
  MAX_BIO,
  MAX_DISPLAY_NAME,
  displayNameOf,
  type SessionUser,
} from "@/lib/session";

type Props = {
  open: boolean;
  user: SessionUser | null;
  onClose: () => void;
  onSaved: (user: SessionUser) => void;
};

/** The session cookie has to stay small, so the picture is cropped and shrunk here. */
const AVATAR_PIXELS = 64;

async function shrinkToAvatar(file: File): Promise<string> {
  if (!file.type.startsWith("image/")) throw new Error("pick an image file (JPG, PNG or WebP)");
  const bitmap = await createImageBitmap(file);
  const scale = Math.max(AVATAR_PIXELS / bitmap.width, AVATAR_PIXELS / bitmap.height);
  const width = Math.max(1, Math.round(bitmap.width * scale));
  const height = Math.max(1, Math.round(bitmap.height * scale));
  const canvas = document.createElement("canvas");
  canvas.width = AVATAR_PIXELS;
  canvas.height = AVATAR_PIXELS;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("this browser can't prepare the picture");
  ctx.drawImage(
    bitmap,
    Math.round((AVATAR_PIXELS - width) / 2),
    Math.round((AVATAR_PIXELS - height) / 2),
    width,
    height,
  );
  return canvas.toDataURL("image/jpeg", 0.55);
}

export default function EditProfileDialog({ open, user, onClose, onSaved }: Props) {
  const [displayName, setDisplayName] = useState("");
  const [bio, setBio] = useState("");
  const [avatar, setAvatar] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [preparing, setPreparing] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setDisplayName(user ? displayNameOf(user) : "");
    setBio(user?.bio ?? "");
    setAvatar(user?.avatar ?? "");
    setError("");
    setSaving(false);
    setPreparing(false);
  }, [open, user]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open || !user) return null;

  const initial = displayNameOf(user).charAt(0).toUpperCase() || "?";

  const pickFile = async (file: File | undefined) => {
    if (!file) return;
    setError("");
    setPreparing(true);
    try {
      setAvatar(await shrinkToAvatar(file));
    } catch (issue) {
      setError((issue as Error).message);
    } finally {
      setPreparing(false);
      if (fileInput.current) fileInput.current.value = "";
    }
  };

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    setError("");
    setSaving(true);
    try {
      const response = await fetch("/api/session", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ displayName, bio, avatar }),
      });
      const body = (await response.json().catch(() => ({}))) as {
        user?: SessionUser;
        error?: string;
      };
      if (!response.ok || !body.user) {
        setError(body.error ?? "could not save your profile");
        return;
      }
      onSaved(body.user);
      onClose();
    } catch {
      setError("could not save your profile — check your connection");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 overflow-y-auto bg-black/35 px-3 py-8 backdrop-blur-[1px] sm:py-16"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <form
        role="dialog"
        aria-modal="true"
        aria-label="Edit profile"
        onSubmit={save}
        className="mx-auto w-full max-w-md overflow-hidden rounded-2xl border border-black/10 bg-[#fdf8f1] shadow-[0_24px_60px_rgba(0,0,0,0.35)]"
      >
        <div className="flex items-center gap-3 border-b border-black/10 px-5 py-4">
          <h2 className="text-[18px] font-bold tracking-tight text-[#4a0f0f]">Edit profile</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="ml-auto rounded-full p-1.5 text-[#6b1414] transition hover:bg-black/[0.06]"
          >
            <svg
              viewBox="0 0 24 24"
              aria-hidden="true"
              className="h-4 w-4"
              fill="none"
              stroke="currentColor"
              strokeWidth={2.2}
              strokeLinecap="round"
            >
              <path d="m6 6 12 12M18 6 6 18" />
            </svg>
          </button>
        </div>

        <div className="space-y-4 px-5 py-4">
          <div className="flex items-center gap-3.5">
            {avatar ? (
              <img
                src={avatar}
                alt=""
                className="h-16 w-16 shrink-0 rounded-full object-cover ring-2 ring-[#e6cfc7]"
              />
            ) : (
              <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-[#f3dcd6] text-[20px] font-bold text-[#6b1414] ring-2 ring-[#e6cfc7]">
                {initial}
              </span>
            )}
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => fileInput.current?.click()}
                disabled={preparing}
                className="rounded-md border border-[#6b1414]/30 px-3 py-1.5 text-[12px] font-semibold text-[#6b1414] transition hover:bg-[#f6e3e0] disabled:opacity-60"
              >
                {preparing ? "Preparing…" : avatar ? "Change picture" : "Add picture"}
              </button>
              {avatar && (
                <button
                  type="button"
                  onClick={() => setAvatar("")}
                  className="text-[12px] font-medium text-slate-600 underline-offset-2 transition hover:underline"
                >
                  Remove
                </button>
              )}
              <input
                ref={fileInput}
                type="file"
                accept="image/*"
                className="sr-only"
                onChange={(event) => void pickFile(event.target.files?.[0])}
              />
              <p className="w-full text-[11px] text-slate-500">
                Square crop, stored small so it stays with your session.
              </p>
            </div>
          </div>

          <label className="block">
            <span className="mb-1 block text-[12px] font-semibold text-[#3b0d0d]">
              Display name
            </span>
            <input
              value={displayName}
              onChange={(event) => setDisplayName(event.target.value)}
              maxLength={MAX_DISPLAY_NAME}
              required
              className="w-full rounded-xl border border-black/10 bg-white px-3 py-2 text-[13px] text-slate-800 shadow-sm outline-none focus:border-red-800/40 focus:ring-2 focus:ring-red-800/10"
            />
            <span className="mt-1 block text-[11px] text-slate-500">
              Shown on your posts and comments.
            </span>
          </label>

          <label className="block">
            <span className="mb-1 flex items-baseline justify-between gap-2">
              <span className="text-[12px] font-semibold text-[#3b0d0d]">Bio</span>
              <span className="font-mono text-[10.5px] tabular-nums text-slate-500">
                {bio.length}/{MAX_BIO}
              </span>
            </span>
            <textarea
              value={bio}
              onChange={(event) => setBio(event.target.value)}
              rows={3}
              maxLength={MAX_BIO}
              placeholder="A line about you — course, dorm, how you can be reached…"
              className="w-full resize-y rounded-xl border border-black/10 bg-white px-3 py-2 text-[13px] text-slate-800 shadow-sm outline-none placeholder:text-[#c99a92] focus:border-red-800/40 focus:ring-2 focus:ring-red-800/10"
            />
          </label>

          <p className="text-[11px] text-slate-500">Signed in as {user.email}</p>
          {error && <p className="text-[12px] font-medium text-red-700">{error}</p>}
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-black/10 px-5 py-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-md px-3 py-1.5 text-[12.5px] font-semibold text-slate-600 transition hover:bg-black/[0.05]"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving || preparing}
            className="rounded-md bg-[#5d1414] px-3.5 py-1.5 text-[12.5px] font-semibold text-white shadow-sm transition hover:bg-[#4a0f0f] disabled:opacity-60"
          >
            {saving ? "Saving…" : "Save changes"}
          </button>
        </div>
      </form>
    </div>
  );
}
