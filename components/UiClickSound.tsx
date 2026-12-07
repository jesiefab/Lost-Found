"use client";

import { useEffect } from "react";

/**
 * A short beep for every click, anywhere on the page: buttons, links, post
 * cards, notification rows, dialog backdrops, empty space.
 *
 * The sound is decoded once into an AudioBuffer and a fresh source node is
 * started per click, so the second, tenth and hundredth click sound exactly
 * like the first — reusing one <audio> element is what made replays silent.
 */
let context: AudioContext | null = null;
let decoded: AudioBuffer | null = null;
let decoding: Promise<AudioBuffer | null> | null = null;
const VOLUME = 0.4;

function audioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  if (context) return context;
  const Ctor =
    window.AudioContext ??
    (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  try {
    context = new Ctor();
  } catch {
    return null;
  }
  return context;
}

/** Decoding works while the context is still suspended, so this can preload. */
function loadBuffer(ctx: AudioContext): Promise<AudioBuffer | null> {
  if (decoded) return Promise.resolve(decoded);
  if (decoding) return decoding;
  decoding = fetch("/sounds/ui-click.mp3")
    .then((response) => (response.ok ? response.arrayBuffer() : null))
    .then((bytes) => (bytes ? ctx.decodeAudioData(bytes) : null))
    .then((buffer) => {
      decoded = buffer;
      decoding = null;
      return buffer;
    })
    .catch(() => {
      decoding = null;
      return null;
    });
  return decoding;
}

/** Plain <audio> fallback for a browser without Web Audio. */
function playFallback(): void {
  if (typeof Audio === "undefined") return;
  try {
    const audio = new Audio("/sounds/ui-click.mp3");
    audio.volume = VOLUME;
    void audio.play().catch(() => undefined);
  } catch {
    // Silence is always better than a broken click.
  }
}

function play(): void {
  const ctx = audioContext();
  if (!ctx) {
    playFallback();
    return;
  }
  const start = () => {
    void loadBuffer(ctx)
      .then((buffer) => {
        if (!buffer) {
          playFallback();
          return;
        }
        const source = ctx.createBufferSource();
        const gain = ctx.createGain();
        gain.gain.value = VOLUME;
        source.buffer = buffer;
        source.connect(gain);
        gain.connect(ctx.destination);
        source.start();
      })
      .catch(playFallback);
  };
  if (ctx.state === "running") {
    start();
    return;
  }
  // The first click is also the gesture that lets the browser start audio.
  void ctx
    .resume()
    .then(() => {
      if (ctx.state === "running") start();
      else playFallback();
    })
    .catch(playFallback);
}

/** A disabled control does nothing, so it stays silent too. */
function isDeadControl(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false;
  const control = target.closest("button, input, select, textarea, [aria-disabled='true']");
  if (!control) return false;
  if (control instanceof HTMLButtonElement || control instanceof HTMLInputElement) {
    return control.disabled;
  }
  return control.getAttribute("aria-disabled") === "true";
}

export default function UiClickSound() {
  useEffect(() => {
    // Warm the buffer before any click so the very first press is instant.
    const ctx = audioContext();
    if (ctx) void loadBuffer(ctx);

    const onPointerDown = (event: PointerEvent) => {
      // Left button / touch / pen only; a right-click menu stays quiet.
      if (event.button !== 0) return;
      if (isDeadControl(event.target)) return;
      play();
    };

    document.addEventListener("pointerdown", onPointerDown, true);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown, true);
    };
  }, []);

  return null;
}
