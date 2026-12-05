"use client";

import Link from "next/link";
import { useEffect } from "react";
import { formatIstDateString, formatMinutes } from "@/lib/time";

export interface TimeSlotOption {
  start_minute: number;
  available: boolean;
  reason?: string;
}

export function TimeSlotSheet({
  open,
  onClose,
  date,
  localityId,
  locName,
  slots,
  slotsLoading,
  slotsError,
  selectedMinute,
  onSelectMinute,
}: {
  open: boolean;
  onClose: () => void;
  date: string;
  localityId: number | "";
  locName?: string;
  slots: TimeSlotOption[] | null;
  slotsLoading: boolean;
  slotsError: string;
  selectedMinute: number | null;
  onSelectMinute: (minute: number) => void;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center sm:items-center"
      role="dialog"
      aria-modal="true"
      aria-labelledby="time-slot-sheet-title"
    >
      <button
        type="button"
        aria-label="Close timing sheet"
        className="fixed inset-0 bg-plum-deep/50 backdrop-blur-[2px]"
        onClick={onClose}
      />
      <div
        className="relative z-10 w-full max-w-lg max-h-[85vh] overflow-y-auto rounded-t-[var(--radius-lg)] bg-ivory p-5 shadow-lift sm:rounded-[var(--radius-lg)] sm:p-6"
        style={{ paddingBottom: "max(1.25rem, env(safe-area-inset-bottom))" }}
      >
        <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-plum/20 sm:hidden" aria-hidden />
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 id="time-slot-sheet-title" className="font-display text-2xl text-plum">
              Select timing
            </h3>
            <p className="mt-0.5 text-xs text-muted">
              {date ? formatIstDateString(date, true) : "Pick a date"} · IST{locName ? ` · ${locName}` : ""}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border hairline bg-white text-plum hover:border-rose"
          >
            ✕
          </button>
        </div>

        <div className="mt-4" aria-live="polite">
          {!localityId ? (
            <div className="space-y-3">
              <p className="text-sm text-muted">Add your address first to see available start times in your area.</p>
              <button type="button" className="btn btn-secondary w-full" onClick={onClose}>
                Add address
              </button>
            </div>
          ) : slotsLoading ? (
            <div className="flex items-center gap-2 py-4 text-muted" role="status">
              <span className="btn-spinner" aria-hidden="true" />
              <span>Checking artist availability…</span>
            </div>
          ) : slotsError ? (
            <p className="field-error">{slotsError}</p>
          ) : slots && slots.some((s) => s.available) ? (
            <div className="animate-fade-slide-up">
              <div className="grid grid-cols-3 gap-2 sm:grid-cols-4" role="radiogroup" aria-label="Start time">
                {slots
                  .filter((s) => s.reason !== "past")
                  .map((s) => (
                    <button
                      key={s.start_minute}
                      type="button"
                      role="radio"
                      aria-checked={selectedMinute === s.start_minute}
                      disabled={!s.available}
                      onClick={() => onSelectMinute(s.start_minute)}
                      className={`h-12 rounded-[var(--radius-sm)] border text-sm font-semibold transition-all duration-150 ease-[var(--ease-spring)] disabled:cursor-not-allowed disabled:border-transparent disabled:bg-blush/40 disabled:text-muted disabled:line-through ${
                        selectedMinute === s.start_minute
                          ? "border-plum bg-plum text-ivory shadow-sm scale-[1.02]"
                          : "hairline bg-white hover:border-rose hover:-translate-y-0.5 active:scale-95"
                      }`}
                    >
                      {formatMinutes(s.start_minute)}
                    </button>
                  ))}
              </div>
              <p className="mt-3 text-xs text-muted">Crossed-out times are already booked or outside artist hours.</p>
            </div>
          ) : (
            <div className="space-y-3 rounded-[var(--radius-md)] border hairline bg-white p-4">
              <p className="font-semibold text-plum">No artist is available on this date for your area.</p>
              <p className="text-sm text-muted">
                Try another date, or{" "}
                <Link href="/contact" className="link">
                  contact us
                </Link>{" "}
                and we’ll try to arrange one.
              </p>
              <button type="button" className="btn btn-secondary w-full" onClick={onClose}>
                Choose another date
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
