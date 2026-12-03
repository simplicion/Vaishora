"use client";

import React, { useEffect, useRef, useState, useCallback } from "react";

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
  const [rendered, setRendered] = useState(open);
  const [closing, setClosing] = useState(false);
  const [prevOpen, setPrevOpen] = useState(open);
  const sheetRef = useRef<HTMLDivElement>(null);
  const dragStartY = useRef<number | null>(null);
  const dragCurrentY = useRef<number | null>(null);

  if (open !== prevOpen) {
    setPrevOpen(open);
    if (open) {
      setRendered(true);
      setClosing(false);
    } else if (rendered) {
      setClosing(true);
    }
  }

  // Tear down the dialog after its close transition completes.
  useEffect(() => {
    if (open || !rendered) return;
    const timer = setTimeout(() => {
      setRendered(false);
      setClosing(false);
    }, 260);
    return () => clearTimeout(timer);
  }, [open, rendered]);

  const handleClose = useCallback(() => {
    setClosing(true);
    setTimeout(() => {
      onClose();
    }, 240);
  }, [onClose]);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") handleClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    const origOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = origOverflow;
    };
  }, [open, handleClose]);

  // Touch drag-to-dismiss gesture on mobile
  const handleTouchStart = (e: React.TouchEvent) => {
    dragStartY.current = e.touches[0].clientY;
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (dragStartY.current === null) return;
    const currentY = e.touches[0].clientY;
    const deltaY = currentY - dragStartY.current;
    if (deltaY > 0 && sheetRef.current) {
      dragCurrentY.current = deltaY;
      sheetRef.current.style.transform = `translateY(${deltaY}px)`;
    }
  };

  const handleTouchEnd = () => {
    if (dragCurrentY.current && dragCurrentY.current > 100) {
      handleClose();
    } else if (sheetRef.current) {
      sheetRef.current.style.transform = "";
    }
    dragStartY.current = null;
    dragCurrentY.current = null;
  };

  if (!rendered) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col justify-end sm:items-center sm:justify-center"
      role="dialog"
      aria-modal="true"
      aria-labelledby="bottomsheet-title"
    >
      {/* Backdrop with smooth fade in / fade out */}
      <div
        className={`fixed inset-0 bg-plum-deep/50 backdrop-blur-xs transition-opacity duration-260 ease-out ${
          closing ? "opacity-0 pointer-events-none" : "opacity-100 animate-in fade-in"
        }`}
        onClick={handleClose}
        aria-hidden="true"
      />

      {/* Sheet Content: Smooth slide up from bottom / slide down on close */}
      <div
        ref={sheetRef}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        className={`relative z-50 flex max-h-[88svh] w-full flex-col rounded-t-[24px] sm:rounded-[24px] bg-ivory shadow-2xl transition-all duration-260 ease-[cubic-bezier(0.32,0.72,0,1)] sm:max-w-xl sm:border hairline ${
          closing
            ? "translate-y-full opacity-0 pointer-events-none sm:translate-y-6 sm:scale-95"
            : "translate-y-0 opacity-100 animate-in slide-in-from-bottom sm:slide-in-from-bottom-6 sm:zoom-in-95"
        }`}
      >
        {/* Mobile Drag Indicator Handle */}
        <div className="mx-auto mt-3 h-1.5 w-12 rounded-full bg-plum/20 sm:hidden cursor-grab active:cursor-grabbing" aria-hidden />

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
              onClick={handleClose}
              className="grid h-8 w-8 place-items-center rounded-full bg-blush/60 text-plum transition-all hover:bg-blush hover:text-plum-ink active:scale-95"
              aria-label="Close filters"
            >
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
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
              className="btn btn-ghost text-sm px-4 py-2.5 hover:text-rose-deep"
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
              handleClose();
            }}
            className="btn btn-primary text-sm flex-1 sm:flex-none px-6 py-2.5 shadow-sm active:scale-98 transition-transform"
          >
            {applyLabel}
          </button>
        </footer>
      </div>
    </div>
  );
}
