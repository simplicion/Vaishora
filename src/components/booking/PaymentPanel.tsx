"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { formatPaise } from "@/lib/money";
import {
  createPaymentOrder,
  openRazorpayCheckout,
  preloadRazorpay,
  verifyRazorpayPayment,
  type CreateOrderResult,
  type PaymentOrder,
  type RazorpaySuccessPayload,
} from "@/lib/payments/razorpay-checkout";

export function PaymentPanel({
  token,
  groupToken,
  advancePaise,
  holdExpiresAt,
  supportWhatsapp,
  initialPayHint,
}: {
  token?: string;
  groupToken?: string;
  advancePaise: number;
  holdExpiresAt: string | null;
  supportWhatsapp: string;
  initialPayHint?: string;
}) {
  const target = groupToken ? { groupToken } : { bookingToken: token };
  const router = useRouter();
  const [state, setState] = useState<"idle" | "opening" | "verifying" | "failed" | "unavailable">(
    initialPayHint === "verify_failed" ? "failed" : "idle",
  );
  const [message, setMessage] = useState(
    initialPayHint === "verify_failed"
      ? "We could not confirm your payment yet. If money was deducted, it will be confirmed automatically or refunded. You can also try again."
      : "",
  );
  const [mockOrder, setMockOrder] = useState<PaymentOrder | null>(null);
  const [remaining, setRemaining] = useState<number | null>(null);
  const prefetchedOrderRef = useRef<Promise<CreateOrderResult> | null>(null);

  useEffect(() => {
    preloadRazorpay();
    if (!groupToken && !token) return;
    const p = createPaymentOrder(groupToken ? { groupToken } : { bookingToken: token });
    prefetchedOrderRef.current = p;
    p.catch(() => {
      if (prefetchedOrderRef.current === p) prefetchedOrderRef.current = null;
    });
  }, [groupToken, token]);

  useEffect(() => {
    if (!holdExpiresAt) return;
    const end = new Date(holdExpiresAt).getTime();
    const tick = () => setRemaining(Math.max(0, Math.floor((end - Date.now()) / 1000)));
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [holdExpiresAt]);

  useEffect(() => {
    if (remaining === 0) router.refresh();
  }, [remaining, router]);

  async function verify(payload: RazorpaySuccessPayload) {
    setState("verifying");
    setMessage("Confirming your payment with the bank…");
    try {
      const outcome = await verifyRazorpayPayment(target, payload);
      if (outcome === "failed") {
        setState("failed");
        setMessage("The payment did not go through. No money was taken. You can try again.");
        return;
      }
      if (outcome === "pending") {
        setState("idle");
        setMessage("Your payment is being processed by the bank. This page will update once it is confirmed.");
      }
      router.refresh();
    } catch (e) {
      setState("failed");
      setMessage((e as Error).message);
    }
  }

  async function pay() {
    setState("opening");
    setMessage("");
    try {
      const pending = prefetchedOrderRef.current;
      prefetchedOrderRef.current = null;
      const created = pending ? await pending.catch(() => createPaymentOrder(target)) : await createPaymentOrder(target);
      if (created.status === "unavailable") {
        setState("unavailable");
        setMessage(created.error);
        return;
      }
      if (created.order.provider === "mock") {
        setMockOrder(created.order);
        setState("idle");
        return;
      }
      await openRazorpayCheckout(created.order, {
        onSuccess: async (payload) => {
          await verify(payload);
        },
        onFailure: (description) => {
          setState("failed");
          setMessage(description);
        },
        onDismiss: (hadFailure) => {
          if (!hadFailure) setState((s) => (s === "opening" ? "idle" : s));
        },
      });
    } catch (e) {
      setState("failed");
      setMessage((e as Error).message);
    }
  }

  async function mockComplete(outcome: "success" | "failure") {
    if (!mockOrder) return;
    const res = await fetch("/api/payments/mock", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ orderId: mockOrder.orderId, outcome }),
    });
    const json = await res.json();
    setMockOrder(null);
    if (!res.ok) {
      setState("failed");
      setMessage(json.error);
      return;
    }
    await verify(json);
  }

  const mm = remaining != null ? `${Math.floor(remaining / 60)}:${String(remaining % 60).padStart(2, "0")}` : null;

  return (
    <div className="card p-5">
      <h2 className="font-sans text-lg font-semibold text-plum-ink">Pay the advance to confirm</h2>
      <p className="mt-1 text-sm text-muted">
        Your slot is reserved{mm ? <> for <span className="font-semibold text-plum tabular-nums">{mm}</span></> : null}. Payments are processed securely by Razorpay; we never see or store card details.
      </p>
      <button type="button" className="btn btn-primary mt-4 w-full sm:w-auto" onClick={pay} disabled={state === "opening" || state === "verifying" || remaining === 0}>
        {state === "verifying" ? "Confirming…" : state === "opening" ? "Opening payment…" : state === "failed" ? `Try again — pay ${formatPaise(advancePaise)}` : `Pay ${formatPaise(advancePaise)}`}
      </button>
      {message && (
        <p className={`mt-3 text-sm ${state === "failed" || state === "unavailable" ? "text-danger" : "text-muted"}`} role="status">
          {message}
        </p>
      )}
      {state === "unavailable" && supportWhatsapp && (
        <a className="btn btn-secondary mt-3" href={`https://wa.me/${supportWhatsapp.replace(/\D/g, "")}`} target="_blank" rel="noopener">
          Message us on WhatsApp
        </a>
      )}

      {mockOrder && (
        <div className="mt-4 rounded-[var(--radius-md)] border-2 border-dashed border-gold p-4" role="dialog" aria-label="Test payment">
          <p className="text-sm font-semibold">Test payment gateway (development only)</p>
          <p className="mt-1 text-xs text-muted">No real money moves. This panel cannot appear in production. The result still goes through server-side signature verification.</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" className="btn btn-primary min-h-[42px]" onClick={() => mockComplete("success")}>
              Simulate successful payment
            </button>
            <button type="button" className="btn btn-secondary min-h-[42px]" onClick={() => mockComplete("failure")}>
              Simulate failed payment
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
