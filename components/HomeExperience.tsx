"use client";

import { useCallback, useEffect, useRef } from "react";
import { setHomeView, type HomeView } from "@/lib/homeView";
import Board from "./Board";
import Landing from "./Landing";

export default function HomeExperience() {
  const browseRef = useRef<HTMLDivElement | null>(null);
  const viewRef = useRef<HomeView>("landing");
  const lockRef = useRef(false);
  const unlockTimer = useRef<number | null>(null);
  const touchStartY = useRef<number | null>(null);

  const getBrowseTop = useCallback(
    () => browseRef.current?.offsetTop ?? window.innerHeight,
    [],
  );

  const applyView = useCallback((next: HomeView) => {
    if (viewRef.current === next) return;
    viewRef.current = next;
    setHomeView(next);
  }, []);

  const scrollToY = useCallback((top: number) => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    lockRef.current = true;
    if (unlockTimer.current) window.clearTimeout(unlockTimer.current);
    unlockTimer.current = window.setTimeout(
      () => {
        lockRef.current = false;
      },
      reduce ? 80 : 800,
    );
    window.scrollTo({ top, behavior: reduce ? "auto" : "smooth" });
  }, []);

  const goToBrowse = useCallback(() => scrollToY(getBrowseTop()), [getBrowseTop, scrollToY]);

  // The landing page rides above the board. Crossing the boundary switches
  // the view so the sidebar belongs to the board only.
  useEffect(() => {
    const sync = () => {
      const browseTop = getBrowseTop();
      applyView(window.scrollY >= browseTop - 2 ? "browse" : "landing");
    };
    sync();
    window.addEventListener("scroll", sync, { passive: true });
    window.addEventListener("resize", sync);
    return () => {
      window.removeEventListener("scroll", sync);
      window.removeEventListener("resize", sync);
    };
  }, [applyView, getBrowseTop]);

  useEffect(
    () => () => {
      if (unlockTimer.current) window.clearTimeout(unlockTimer.current);
      setHomeView("landing");
    },
    [],
  );

  // One wheel notch moves between the two full views instead of leaving the
  // landing page half off screen. Inside the board, normal scrolling applies.
  useEffect(() => {
    const onWheel = (event: WheelEvent) => {
      if (event.ctrlKey || Math.abs(event.deltaY) < Math.abs(event.deltaX)) return;
      const browseTop = getBrowseTop();
      const y = window.scrollY;

      if (lockRef.current) {
        if (viewRef.current === "landing" || y <= browseTop + 4) event.preventDefault();
        return;
      }

      if (viewRef.current === "landing") {
        if (event.deltaY > 0) {
          event.preventDefault();
          scrollToY(browseTop);
        } else if (event.deltaY < 0 && y > 0) {
          event.preventDefault();
          scrollToY(0);
        }
        return;
      }

      if (event.deltaY < 0 && y <= browseTop + 4) {
        event.preventDefault();
        scrollToY(0);
      }
    };

    window.addEventListener("wheel", onWheel, { passive: false });
    return () => window.removeEventListener("wheel", onWheel);
  }, [getBrowseTop, scrollToY]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.altKey || event.ctrlKey || event.metaKey) return;
      const target = event.target as HTMLElement | null;
      if (target?.closest("input, textarea, select, [contenteditable='true']")) return;

      const browseTop = getBrowseTop();
      const y = window.scrollY;

      if (viewRef.current === "landing") {
        if (event.key === "ArrowDown" || event.key === "PageDown" || event.key === " ") {
          event.preventDefault();
          scrollToY(browseTop);
        } else if ((event.key === "ArrowUp" || event.key === "PageUp") && y > 0) {
          event.preventDefault();
          scrollToY(0);
        }
        return;
      }

      if (event.key === "ArrowUp" || event.key === "PageUp" || event.key === "Home") {
        if (y <= browseTop + 4) {
          event.preventDefault();
          scrollToY(0);
        }
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [getBrowseTop, scrollToY]);

  useEffect(() => {
    const onTouchStart = (event: TouchEvent) => {
      touchStartY.current = event.touches.length === 1 ? event.touches[0].clientY : null;
    };
    const onTouchMove = (event: TouchEvent) => {
      if (event.touches.length !== 1 || touchStartY.current === null) return;
      const dy = touchStartY.current - event.touches[0].clientY;
      const y = window.scrollY;
      if (viewRef.current === "landing") {
        event.preventDefault();
      } else if (dy < 0 && y <= getBrowseTop() + 4) {
        event.preventDefault();
      }
    };
    const onTouchEnd = (event: TouchEvent) => {
      const start = touchStartY.current;
      touchStartY.current = null;
      if (start === null) return;
      const end = event.changedTouches[0]?.clientY ?? start;
      const dy = start - end; // positive: finger moved up
      if (lockRef.current || Math.abs(dy) < 24) return;
      const browseTop = getBrowseTop();
      const y = window.scrollY;
      if (viewRef.current === "landing") {
        scrollToY(dy > 0 ? browseTop : 0);
      } else if (dy < 0 && y <= browseTop + 4) {
        scrollToY(0);
      }
    };

    window.addEventListener("touchstart", onTouchStart, { passive: true });
    window.addEventListener("touchmove", onTouchMove, { passive: false });
    window.addEventListener("touchend", onTouchEnd, { passive: true });
    return () => {
      window.removeEventListener("touchstart", onTouchStart);
      window.removeEventListener("touchmove", onTouchMove);
      window.removeEventListener("touchend", onTouchEnd);
    };
  }, [getBrowseTop, scrollToY]);

  return (
    <div className="relative">
      <Landing onSearch={goToBrowse} />
      <div id="browse" ref={browseRef} className="relative min-h-screen">
        <Board />
      </div>
    </div>
  );
}
