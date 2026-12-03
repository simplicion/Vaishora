"use client";

import React, { useEffect, useRef } from "react";
import { useAnimatedPresence } from "@/lib/useAnimatedPresence";

export interface DrawerProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  maxWidth?: "md" | "lg" | "xl" | "2xl";
}

const MAX_WIDTHS = {
  md: "md:max-w-md",
  lg: "md:max-w-lg",
  xl: "md:max-w-xl",
  "2xl": "md:max-w-2xl",
};

/**
 * Responsive drawer:
 * - Mobile: opens full screen for focused, native-like form completion.
 * - Desktop (PC): slides out as a sleek side drawer from the right.
 */
export function Drawer({
  open,
  onClose,
  title,
  subtitle,
  children,
  maxWidth = "xl",
}: DrawerProps) {
  const drawerRef = useRef<HTMLDivElement>(null);
  const { rendered, closing } = useAnimatedPresence(open, 220);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    const origOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = origOverflow;
    };
  }, [open, onClose]);

  if (!rendered) return null;

  return (
    <div
      className="fixed inset-0 z-50"
      role="dialog"
      aria-modal="true"
      aria-labelledby="drawer-title"
    >
      {/* Backdrop */}
      <div
        className={`fixed inset-0 bg-plum-deep/50 backdrop-blur-xs ${
          closing ? "animate-backdrop-out pointer-events-none" : "animate-backdrop-in"
        }`}
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Drawer content: Full screen on mobile, side drawer on PC */}
      <div
        ref={drawerRef}
        className={`fixed inset-0 z-50 flex flex-col bg-ivory shadow-2xl md:inset-y-0 md:right-0 md:left-auto md:w-full ${MAX_WIDTHS[maxWidth]} md:rounded-l-2xl md:border-l md:border-plum/15 ${
          closing ? "animate-drawer-out pointer-events-none" : "animate-drawer-in"
        }`}
      >
        {/* Sticky Header */}
        <header className="sticky top-0 z-20 flex items-start justify-between gap-4 border-b hairline bg-ivory/95 px-5 py-4 backdrop-blur-md sm:px-6">
          <div className="min-w-0 flex-1">
            <h2 id="drawer-title" className="font-display text-2xl text-plum sm:text-3xl leading-tight">
              {title}
            </h2>
            {subtitle && <p className="mt-1 text-xs text-muted sm:text-sm">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="grid h-9 w-9 flex-none place-items-center rounded-full bg-blush/60 text-plum transition-all duration-200 ease-[var(--ease-spring)] hover:rotate-90 hover:scale-105 hover:bg-blush hover:text-plum-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-plum"
            aria-label="Close"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        </header>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto px-5 py-5 sm:px-6 sm:py-6">
          {children}
        </div>
      </div>
    </div>
  );
}
