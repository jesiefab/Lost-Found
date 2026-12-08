"use client";

import { useEffect } from "react";

/**
 * A soft bubble on presses: one short sine note gliding up a fifth, synthesised
 * with the Web Audio API so there is no audio file to fetch. Browsers only
 * allow audio after a gesture, so the AudioContext is created on the first
 * press and reused afterwards.
 */
export default function ClickSound() {
  useEffect(() => {
    const legacy = window as Window & { webkitAudioContext?: typeof AudioContext };
    let context: AudioContext | null = null;

    function audio(): AudioContext | null {
      if (context) return context;
      const Ctor = window.AudioContext ?? legacy.webkitAudioContext;
      if (!Ctor) return null;
      context = new Ctor();
      return context;
    }

    function play(element: Element) {
      // A disabled control does nothing, so it stays silent too.
      if (element.closest('[aria-disabled="true"], [disabled]')) return;
      const ctx = audio();
      if (!ctx) return;
      if (ctx.state === "suspended") void ctx.resume();

      const now = ctx.currentTime;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.16, now + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.102);
      gain.connect(ctx.destination);

      const osc = ctx.createOscillator();
      osc.type = "sine";
      osc.frequency.setValueAtTime(560, now);
      osc.frequency.exponentialRampToValueAtTime(1250, now + 0.06);
      osc.connect(gain);
      osc.start(now);
      osc.stop(now + 0.12);
    }

    function onClick(event: MouseEvent) {
      const element =
        event.target instanceof Element
          ? event.target.closest('button, a[href], [role="button"], summary')
          : null;
      if (!element) return;
      play(element);
    }

    document.addEventListener("click", onClick, true);
    return () => {
      document.removeEventListener("click", onClick, true);
      void context?.close().catch(() => {});
      context = null;
    };
  }, []);

  return null;
}
