"use client";

export interface RazorpaySuccessPayload {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
}

export interface PaymentOrder {
  provider: "razorpay" | "mock";
  keyId: string;
  orderId: string;
  amount: number;
  currency: string;
  bookingCode: string;
  prefill: { name: string; contact: string; email?: string };
}

export type VerifyOutcome = "captured" | "pending" | "failed";
export type PaymentTarget = string | { bookingToken?: string; groupToken?: string };

function targetBody(target: PaymentTarget): { bookingToken?: string; groupToken?: string } {
  return typeof target === "string" ? { bookingToken: target } : target;
}

declare global {
  interface Window {
    Razorpay?: new (opts: Record<string, unknown>) => {
      open: () => void;
      on: (ev: string, cb: (r: { error?: { description?: string } }) => void) => void;
    };
  }
}

let razorpayScriptPromise: Promise<void> | null = null;

export function loadRazorpay(): Promise<void> {
  if (typeof window === "undefined") return Promise.reject(new Error("Razorpay checkout requires a browser"));
  if (window.Razorpay) return Promise.resolve();
  if (razorpayScriptPromise) return razorpayScriptPromise;
  razorpayScriptPromise = new Promise<void>((resolve, reject) => {
    const s = document.createElement("script");
    s.src = "https://checkout.razorpay.com/v1/checkout.js";
    s.async = true;
    s.onload = () => {
      if (window.Razorpay) resolve();
      else {
        razorpayScriptPromise = null;
        reject(new Error("Payment window failed to initialise. Please try again."));
      }
    };
    s.onerror = () => {
      razorpayScriptPromise = null;
      reject(new Error("Could not load the payment window. Check your connection and try again."));
    };
    document.body.appendChild(s);
  });
  return razorpayScriptPromise;
}

let preconnected = false;

/** Preloads Razorpay checkout.js and preconnects in the background so opening payment is instant. */
export function preloadRazorpay(): void {
  if (typeof window === "undefined") return;
  if (!preconnected && document.head) {
    preconnected = true;
    for (const href of ["https://checkout.razorpay.com", "https://api.razorpay.com"]) {
      const link = document.createElement("link");
      link.rel = "preconnect";
      link.href = href;
      link.crossOrigin = "anonymous";
      document.head.appendChild(link);
    }
  }
  loadRazorpay().catch(() => {});
}

export type CreateOrderResult =
  | { status: "ok"; order: PaymentOrder }
  | { status: "already_paid" }
  | { status: "unavailable"; error: string };

export async function createPaymentOrder(target: PaymentTarget): Promise<CreateOrderResult> {
  const res = await fetch("/api/payments/order", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(targetBody(target)),
  });
  const json = await res.json().catch(() => ({}));
  if (res.status === 409 && json.code === "already_paid") {
    return { status: "already_paid" };
  }
  if (res.status === 503) {
    return {
      status: "unavailable",
      error: json.error ?? "Online payment is not configured yet. Please contact us on WhatsApp to complete your booking.",
    };
  }
  if (!res.ok) throw new Error(json.error ?? "Could not start payment");
  return { status: "ok", order: json as PaymentOrder };
}

export async function reconcilePayment(target: PaymentTarget): Promise<"confirmed" | "pending" | "unpaid"> {
  try {
    const res = await fetch("/api/payments/reconcile", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(targetBody(target)),
    });
    if (!res.ok) return "unpaid";
    const json = await res.json().catch(() => ({}));
    if (json.outcome === "confirmed") return "confirmed";
    if (json.outcome === "pending") return "pending";
    return "unpaid";
  } catch {
    return "unpaid";
  }
}

export async function verifyRazorpayPayment(target: PaymentTarget, payload: RazorpaySuccessPayload): Promise<VerifyOutcome> {
  const res = await fetch("/api/payments/verify", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ...targetBody(target), ...payload }),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(json.error ?? "We could not verify the payment. If money was deducted, it will be confirmed automatically or refunded.");
  }
  return json.outcome as VerifyOutcome;
}

export async function openRazorpayCheckout(
  order: PaymentOrder,
  callbacks: {
    onSuccess: (payload: RazorpaySuccessPayload) => void | Promise<void>;
    onFailure?: (description: string) => void;
    onDismiss?: (hadFailure: boolean) => void;
  },
): Promise<void> {
  await loadRazorpay();
  let handled = false;
  let hadFailure = false;
  const rz = new window.Razorpay!({
    key: order.keyId,
    amount: order.amount,
    currency: order.currency,
    order_id: order.orderId,
    name: "VAISHORA",
    description: `Advance for booking ${order.bookingCode}`,
    prefill: order.prefill,
    theme: { color: "#4B1D3F" },
    handler: (r: RazorpaySuccessPayload) => {
      handled = true;
      void callbacks.onSuccess(r);
    },
    modal: {
      ondismiss: () => {
        if (!handled) callbacks.onDismiss?.(hadFailure);
      },
    },
  });
  rz.on("payment.failed", (r) => {
    hadFailure = true;
    callbacks.onFailure?.(r.error?.description ?? "The payment failed. No money was taken. You can try again.");
  });
  rz.open();
}

export type BookingCheckoutOutcome = "captured" | "pending" | "failed" | "cancelled" | "verify_failed" | "manual" | "unavailable";

/**
 * Starts payment right after booking (or bulk order) creation on the checkout step.
 */
export async function startBookingCheckout(
  target: PaymentTarget,
  onPhaseChange?: (phase: "opening" | "verifying") => void,
  prefetchedOrder?: PaymentOrder | null,
): Promise<BookingCheckoutOutcome> {
  onPhaseChange?.("opening");
  const [created] = await Promise.all([
    prefetchedOrder ? Promise.resolve({ status: "ok" as const, order: prefetchedOrder }) : createPaymentOrder(target),
    loadRazorpay(),
  ]);
  if (created.status === "already_paid") return "captured";
  if (created.status === "unavailable") return "unavailable";
  if (created.order.provider !== "razorpay") return "manual";

  return new Promise<BookingCheckoutOutcome>((resolve) => {
    let settled = false;
    const finish = (outcome: BookingCheckoutOutcome) => {
      if (settled) return;
      settled = true;
      resolve(outcome);
    };

    void openRazorpayCheckout(created.order, {
      onSuccess: async (payload) => {
        onPhaseChange?.("verifying");
        let lastOutcome: BookingCheckoutOutcome = "verify_failed";
        for (let attempt = 0; attempt < 3; attempt++) {
          try {
            const outcome = await verifyRazorpayPayment(target, payload);
            if (outcome === "captured" || outcome === "failed") {
              finish(outcome);
              return;
            }
            lastOutcome = outcome; // e.g. "pending" while Razorpay settles
          } catch {
            lastOutcome = "verify_failed";
          }
          if (attempt < 2) {
            await new Promise((r) => setTimeout(r, 1200));
          }
        }
        const reconciled = await reconcilePayment(target);
        if (reconciled === "confirmed") {
          finish("captured");
          return;
        }
        finish(lastOutcome);
      },
      onDismiss: (hadFailure) => {
        onPhaseChange?.("verifying");
        void reconcilePayment(target).then((rec) => {
          if (rec === "confirmed") finish("captured");
          else finish(hadFailure ? "failed" : "cancelled");
        });
      },
    }).catch(() => {
      finish("cancelled");
    });
  });
}
