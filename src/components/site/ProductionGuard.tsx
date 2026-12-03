"use client";

import { useEffect, useState } from "react";
import {
  isDevtoolsShortcut,
  isEditableElement,
  isZoomShortcut,
  shouldLockClient,
} from "@/lib/live-guard";

/**
 * Enforces live-site-only restrictions across the public storefront and all dashboards
 * (disables pinch/keyboard/wheel zoom, non-form selection, right-click, and DevTools).
 * Completely inactive on localhost / local development environments.
 */
export function ProductionGuard() {
  const [devtoolsOpen, setDevtoolsOpen] = useState(false);

  useEffect(() => {
    const locked = shouldLockClient({
      nodeEnv: process.env.NODE_ENV,
      hostname: window.location.hostname,
    });
    if (!locked) return;

    const root = document.documentElement;
    root.dataset.liveLock = "1";

    // Ensure viewport meta blocks user zoom on live hosts.
    let meta = document.querySelector<HTMLMetaElement>('meta[name="viewport"]');
    const prevViewportContent = meta?.getAttribute("content") ?? null;
    if (meta) {
      meta.setAttribute(
        "content",
        "width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover",
      );
    } else {
      meta = document.createElement("meta");
      meta.name = "viewport";
      meta.content = "width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover";
      document.head.appendChild(meta);
    }

    const onContextMenu = (e: MouseEvent) => {
      e.preventDefault();
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (isDevtoolsShortcut(e) || isZoomShortcut(e)) {
        e.preventDefault();
        e.stopPropagation();
      }
    };

    const onWheel = (e: WheelEvent) => {
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
      }
    };

    const onGesture = (e: Event) => {
      e.preventDefault();
    };

    const onTouchMulti = (e: TouchEvent) => {
      if (e.touches.length > 1 && !(e.target instanceof HTMLCanvasElement)) {
        e.preventDefault();
      }
    };

    const onSelectStart = (e: Event) => {
      if (!isEditableElement(e.target)) {
        e.preventDefault();
      }
    };

    const onCopyOrCut = (e: ClipboardEvent) => {
      if (!isEditableElement(e.target)) {
        e.preventDefault();
      }
    };

    const onDragStart = (e: DragEvent) => {
      const target = e.target;
      if (isEditableElement(target)) return;
      if (target instanceof HTMLElement && target.closest('[data-allow-drag="true"]')) return;
      e.preventDefault();
    };

    document.addEventListener("contextmenu", onContextMenu, true);
    document.addEventListener("keydown", onKeyDown, true);
    document.addEventListener("wheel", onWheel, { passive: false, capture: true });
    document.addEventListener("gesturestart", onGesture, { passive: false });
    document.addEventListener("gesturechange", onGesture, { passive: false });
    document.addEventListener("gestureend", onGesture, { passive: false });
    document.addEventListener("touchstart", onTouchMulti, { passive: false });
    document.addEventListener("touchmove", onTouchMulti, { passive: false });
    document.addEventListener("selectstart", onSelectStart, true);
    document.addEventListener("copy", onCopyOrCut, true);
    document.addEventListener("cut", onCopyOrCut, true);
    document.addEventListener("dragstart", onDragStart, true);

    const checkDevtools = () => {
      const isTouch = window.matchMedia?.("(pointer: coarse)").matches ?? false;
      const bottomDockOpen =
        !isTouch &&
        window.innerWidth >= 768 &&
        window.outerHeight > 0 &&
        window.outerHeight - window.innerHeight > 240;

      let debuggerTripped = false;
      try {
        const t0 = performance.now();
        // When DevTools debugger is open, browser pauses here cleanly; closed DevTools skips in <1ms.
        new Function("debugger")();
        debuggerTripped = performance.now() - t0 > 90;
      } catch {
        /* ignore under strict script-src CSP */
      }

      const detected = bottomDockOpen || debuggerTripped;
      setDevtoolsOpen((prev) => (prev === detected ? prev : detected));
    };

    const timer = window.setInterval(checkDevtools, 1200);

    return () => {
      delete root.dataset.liveLock;
      if (meta && prevViewportContent !== null) {
        meta.setAttribute("content", prevViewportContent);
      }
      window.clearInterval(timer);
      document.removeEventListener("contextmenu", onContextMenu, true);
      document.removeEventListener("keydown", onKeyDown, true);
      document.removeEventListener("wheel", onWheel, true);
      document.removeEventListener("gesturestart", onGesture);
      document.removeEventListener("gesturechange", onGesture);
      document.removeEventListener("gestureend", onGesture);
      document.removeEventListener("touchstart", onTouchMulti);
      document.removeEventListener("touchmove", onTouchMulti);
      document.removeEventListener("selectstart", onSelectStart, true);
      document.removeEventListener("copy", onCopyOrCut, true);
      document.removeEventListener("cut", onCopyOrCut, true);
      document.removeEventListener("dragstart", onDragStart, true);
    };
  }, []);

  if (!devtoolsOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[9999] flex flex-col items-center justify-center bg-ivory px-6 text-center text-plum-ink"
      role="alertdialog"
      aria-modal="true"
      aria-label="Developer tools restricted"
    >
      <p className="font-display text-3xl text-plum">Developer tools are disabled</p>
      <p className="mt-2 max-w-md text-sm text-muted">
        Inspection and developer tools are disabled on VAISHORA. Close developer tools to continue using the platform.
      </p>
    </div>
  );
}
