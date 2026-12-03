"use client";

import Link from "next/link";
import { useEffect } from "react";
import { formatPaise } from "@/lib/money";

export function PolicySheet({
  open,
  onClose,
  onAcceptAndPay,
  payAmountPaise,
  advancePercent,
  fullRefundHours,
  partialRefundHours,
  partialRefundPercent,
  holdMinutes,
  isFullPayment = false,
}: {
  open: boolean;
  onClose: () => void;
  onAcceptAndPay: () => void;
  payAmountPaise: number;
  advancePercent: number;
  fullRefundHours: number;
  partialRefundHours: number;
  partialRefundPercent: number;
  holdMinutes?: number;
  isFullPayment?: boolean;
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
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center" role="dialog" aria-modal="true" aria-labelledby="policy-sheet-title">
      <button type="button" aria-label="Close policy dialog" className="fixed inset-0 bg-plum-deep/50 backdrop-blur-[2px]" onClick={onClose} />
      <div
        className="relative z-10 w-full max-w-lg rounded-t-[var(--radius-lg)] bg-ivory p-5 shadow-lift sm:rounded-[var(--radius-lg)] sm:p-6"
        style={{ paddingBottom: "max(1.25rem, env(safe-area-inset-bottom))" }}
      >
        <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-plum/20 sm:hidden" aria-hidden />
        <h3 id="policy-sheet-title" className="font-display text-2xl text-plum">
          Cancellation &amp; refund policy
        </h3>
        <ul className="mt-3 list-disc space-y-1.5 pl-5 text-sm text-muted">
          <li>
            {isFullPayment
              ? "You are paying 100% online now with an instant 5% discount (₹0 due after work)."
              : `You pay ${advancePercent}% now; the remaining ${100 - advancePercent}% is paid to the artist after work.`}
          </li>
          <li>Cancel {fullRefundHours}+ hours before start time for a full refund of the amount paid.</li>
          <li>
            Cancel {partialRefundHours}–{fullRefundHours} hours before for a {partialRefundPercent}% refund.
          </li>
          <li>Cancellations within {partialRefundHours} hours are non-refundable.</li>
          <li>If we cannot confirm an artist, you receive a full refund.</li>
          {holdMinutes ? <li>Unpaid bookings are released automatically after {holdMinutes} minutes.</li> : null}
        </ul>
        <p className="mt-3 text-xs text-muted">
          By continuing, you agree to our{" "}
          <Link href="/cancellation-refund" className="link" target="_blank">
            refund policy
          </Link>{" "}
          and{" "}
          <Link href="/terms" className="link" target="_blank">
            terms
          </Link>
          .
        </p>
        <div className="mt-5 grid grid-cols-2 gap-2.5">
          <button type="button" className="btn btn-secondary w-full" onClick={onClose}>
            Cancel
          </button>
          <button type="button" className="btn btn-primary w-full whitespace-nowrap" onClick={onAcceptAndPay}>
            Accept &amp; Pay {formatPaise(payAmountPaise)}
          </button>
        </div>
      </div>
    </div>
  );
}
