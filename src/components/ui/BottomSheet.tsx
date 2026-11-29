"use client";

import React, { useEffect, useRef } from "react";

export interface BottomSheetProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  onReset?: () => void;
  resetLabel?: string;
  applyLabel?: string;
  onApply?: () => void;
  children: React.ReactNode;
  activeCount?: number;
}

export function BottomSheet({
  open,
  onClose,
  title,
  subtitle,
  onReset,
  resetLabel = "Reset all",
  applyLabel = "Apply filters",
  onApply,
  children,
  activeCount = 0,
}: BottomSheetProps) {
  const sheetRef = useRef<HTMLDivElement>(null);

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

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col justify-end sm:items-center sm:justify-center"
      role="dialog"
      aria-modal="true"
      aria-labelledby="bottomsheet-title"
    >
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-plum-deep/50 backdrop-blur-xs transition-opacity duration-300 animate-in fade-in"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Sheet Content: Bottom sheet on mobile, centered modal on desktop */}
      <div
        ref={sheetRef}
        className="relative z-50 flex max-h-[88svh] w-full flex-col rounded-t-[24px] sm:rounded-[24px] bg-ivory shadow-2xl transition-transform duration-300 ease-[var(--ease-out-soft)] animate-in slide-in-from-bottom sm:slide-in-from-bottom-6 sm:max-w-xl sm:border hairline"
      >
        {/* Mobile Drag Indicator Handle */}
        <div className="mx-auto mt-3 h-1.5 w-12 rounded-full bg-plum/20 sm:hidden" aria-hidden />

        {/* Header */}
        <header className="flex items-center justify-between border-b hairline px-5 py-3.5 sm:px-6">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <h2 id="bottomsheet-title" className="font-display text-xl sm:text-2xl text-plum leading-tight">
                {title}
              </h2>
              {activeCount > 0 && (
                <span className="rounded-full bg-plum px-2 py-0.5 text-xs font-semibold text-ivory">
                  {activeCount}
                </span>
              )}
            </div>
            {subtitle && <p className="text-xs text-muted mt-0.5">{subtitle}</p>}
          </div>

          <div className="flex items-center gap-2">
            {onReset && (
              <button
                type="button"
                onClick={onReset}
                className="text-xs font-medium text-rose-deep hover:underline px-2 py-1"
              >
                {resetLabel}
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="grid h-8 w-8 place-items-center rounded-full bg-blush/60 text-plum transition-all hover:bg-blush hover:text-plum-ink"
              aria-label="Close filters"
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                <line x1="18" y1="6" x2="6" y2="18" />
                <line x1="6" y1="6" x2="18" y2="18" />
              </svg>
            </button>
          </div>
        </header>

        {/* Scrollable Body with Filter Sections */}
        <div className="flex-1 overflow-y-auto px-5 py-4 sm:px-6 space-y-6 overscroll-contain">
          {children}
        </div>

        {/* Sticky Footer Action Bar */}
        <footer className="border-t hairline bg-ivory/95 px-5 py-3 sm:px-6 backdrop-blur-sm flex items-center justify-between gap-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          {onReset ? (
            <button
              type="button"
              onClick={onReset}
              className="btn btn-ghost text-sm px-4 py-2.5"
            >
              Clear all
            </button>
          ) : (
            <div />
          )}
          <button
            type="button"
            onClick={() => {
              if (onApply) onApply();
              onClose();
            }}
            className="btn btn-primary text-sm flex-1 sm:flex-none px-6 py-2.5 shadow-sm"
          >
            {applyLabel}
          </button>
        </footer>
      </div>
    </div>
  );
}
