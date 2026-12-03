"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useRef } from "react";

/**
 * Slim top progress bar shown only when a client navigation actually waits >120ms on the network.
 * Keeps the active page readable instead of blanking the screen with full-page loading skeletons.
 */
export function NavigationProgress() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const currentKey = `${pathname ?? ""}?${searchParams?.toString() ?? ""}`;

  const barRef = useRef<HTMLDivElement>(null);
  const activeRef = useRef(false);
  const progressRef = useRef(0);
  const showTimerRef = useRef<number | null>(null);
  const rampTimerRef = useRef<number | null>(null);
  const doneTimerRef = useRef<number | null>(null);
  const safetyTimerRef = useRef<number | null>(null);

  const clearTimers = () => {
    if (showTimerRef.current !== null) window.clearTimeout(showTimerRef.current);
    if (rampTimerRef.current !== null) window.clearInterval(rampTimerRef.current);
    if (doneTimerRef.current !== null) window.clearTimeout(doneTimerRef.current);
    if (safetyTimerRef.current !== null) window.clearTimeout(safetyTimerRef.current);
    showTimerRef.current = null;
    rampTimerRef.current = null;
    doneTimerRef.current = null;
    safetyTimerRef.current = null;
  };

  // Complete cleanly whenever URL finishes changing.
  useEffect(() => {
    clearTimers();
    const bar = barRef.current;
    if (!bar) return;
    if (activeRef.current) {
      activeRef.current = false;
      progressRef.current = 100;
      bar.style.opacity = "1";
      bar.style.width = "100%";
      doneTimerRef.current = window.setTimeout(() => {
        if (!barRef.current) return;
        barRef.current.style.opacity = "0";
        window.setTimeout(() => {
          if (barRef.current && !activeRef.current) {
            progressRef.current = 0;
            barRef.current.style.width = "0%";
          }
        }, 160);
      }, 140);
    }
  }, [currentKey]);

  useEffect(() => {
    const startIfSlow = () => {
      clearTimers();
      showTimerRef.current = window.setTimeout(() => {
        const bar = barRef.current;
        if (!bar) return;
        activeRef.current = true;
        progressRef.current = 24;
        bar.style.opacity = "1";
        bar.style.width = "24%";
        rampTimerRef.current = window.setInterval(() => {
          const el = barRef.current;
          if (!el) return;
          if (progressRef.current < 86) {
            progressRef.current += Math.max(1.5, (90 - progressRef.current) * 0.14);
            el.style.width = `${progressRef.current}%`;
          }
        }, 160);
        safetyTimerRef.current = window.setTimeout(() => {
          clearTimers();
          activeRef.current = false;
          if (barRef.current) {
            barRef.current.style.opacity = "0";
            barRef.current.style.width = "0%";
          }
        }, 8000);
      }, 120);
    };

    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const anchor = e.target instanceof Element ? e.target.closest("a[href]") : null;
      if (!anchor) return;
      const href = anchor.getAttribute("href");
      const target = anchor.getAttribute("target");
      if (!href || href.startsWith("#") || target === "_blank" || anchor.hasAttribute("download")) return;
      try {
        const nextUrl = new URL(href, window.location.href);
        if (nextUrl.origin !== window.location.origin) return;
        if (nextUrl.pathname + nextUrl.search === window.location.pathname + window.location.search) return;
        startIfSlow();
      } catch {
        /* ignore malformed href */
      }
    };

    document.addEventListener("click", onClick, true);
    return () => {
      clearTimers();
      document.removeEventListener("click", onClick, true);
    };
  }, []);

  return (
    <div
      aria-hidden
      className="pointer-events-none fixed inset-x-0 top-0 z-[9998] h-[2.5px] bg-transparent"
    >
      <div
        ref={barRef}
        className="h-full bg-gradient-to-r from-plum via-rose-deep to-gold transition-[width,opacity] duration-150 ease-out"
        style={{ width: "0%", opacity: 0 }}
      />
    </div>
  );
}
