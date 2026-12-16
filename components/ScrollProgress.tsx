"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { getHomeView, subscribeHomeView, type HomeView } from "@/lib/homeView";

/**
 * Thin line at the bottom of the browser. It grows as the page scrolls down
 * and shrinks as the page scrolls up.
 */
export default function ScrollProgress() {
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    const measure = () => {
      const doc = document.documentElement;
      const max = doc.scrollHeight - doc.clientHeight;
      const ratio = max > 0 ? window.scrollY / max : 0;
      setProgress(Math.min(1, Math.max(0, ratio)));
    };

    measure();
    window.addEventListener("scroll", measure, { passive: true });
    window.addEventListener("resize", measure);
    // Results load after the first paint, so the page height can change.
    const observer = new ResizeObserver(measure);
    observer.observe(document.body);

    return () => {
      window.removeEventListener("scroll", measure);
      window.removeEventListener("resize", measure);
      observer.disconnect();
    };
  }, []);

  // The landing page is a single screen, so the progress line belongs to the board only.
  const [view, setView] = useState<HomeView>(getHomeView);
  useEffect(() => subscribeHomeView(setView), []);
  const hideForLanding = usePathname() === "/" && view === "landing";

  if (hideForLanding) return null;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-x-0 bottom-0 z-50 h-1 bg-black/25"
    >
      <div
        className="h-full rounded-r-full bg-[#f2c82f]"
        style={{ width: `${progress * 100}%` }}
      />
    </div>
  );
}
