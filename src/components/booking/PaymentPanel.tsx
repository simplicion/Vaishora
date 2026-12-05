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
  appliedCoupon,
}: {
  token?: string;
  groupToken?: string;
  advancePaise: number;
  holdExpiresAt: string | null;
  supportWhatsapp: string;
  initialPayHint?: string;
  appliedCoupon?: { code: string; discountPaise: number } | null;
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
  const [couponOverride, setCouponOverride] = useState<{
    advancePaise: number;
    coupon: { code: string; discountPaise: number } | null;
  } | null>(null);
  const [couponInput, setCouponInput] = useState(appliedCoupon?.code ?? "");
  const [couponBusy, setCouponBusy] = useState(false);
  const [couponMsg, setCouponMsg] = useState<{ text: string; ok: boolean } | null>(null);
  const prefetchedOrderRef = useRef<Promise<CreateOrderResult> | null>(null);

  const currentAdvancePaise = couponOverride?.advancePaise ?? advancePaise;
  const activeCoupon = couponOverride ? couponOverride.coupon : (appliedCoupon ?? null);

  function prefetchOrder() {
    if (!groupToken && !token) return;
    const p = createPaymentOrder(groupToken ? { groupToken } : { bookingToken: token });
    prefetchedOrderRef.current = p;
    p.catch(() => {
      if (prefetchedOrderRef.current === p) prefetchedOrderRef.current = null;
    });
  }

  useEffect(() => {
    preloadRazorpay();
    prefetchOrder();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [groupToken, token]);

  async function submitCoupon(nextCode: string) {
    setCouponBusy(true);
    setCouponMsg(null);
    try {
      const res = await fetch("/api/payments/coupon", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(groupToken ? { groupToken } : { bookingToken: token }),
          couponCode: nextCode,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setCouponMsg({ text: json.error ?? "Could not apply coupon.", ok: false });
        return;
      }
      if (json.couponCode) {
        setCouponOverride({
          advancePaise: json.advance_paise,
          coupon: { code: json.couponCode, discountPaise: json.discount_paise },
        });
        setCouponInput(json.couponCode);
        setCouponMsg({ text: `Code ${json.couponCode} applied (−${formatPaise(json.discount_paise)}).`, ok: true });
      } else {
        setCouponOverride({ advancePaise: json.advance_paise, coupon: null });
        setCouponInput("");
        setCouponMsg({ text: "Coupon removed.", ok: true });
      }
      prefetchedOrderRef.current = null;
      prefetchOrder();
      router.refresh();
    } catch {
      setCouponMsg({ text: "Could not apply coupon. Please try again.", ok: false });
    } finally {
      setCouponBusy(false);
    }
  }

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
    let lastError: unknown = null;
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const outcome = await verifyRazorpayPayment(target, payload);
        if (outcome === "failed") {
          setState("failed");
          setMessage("The payment did not go through. No money was taken. You can try again.");
          return;
        }
        if (outcome === "captured") {
          if (groupToken || token) {
            router.push("/booking/success");
          } else {
            router.refresh();
          }
          return;
        }
        if (attempt === 2) {
          setState("idle");
          setMessage("Your payment is being processed by the bank. This page will update once it is confirmed.");
          router.refresh();
          return;
        }
      } catch (e) {
        lastError = e;
      }
      if (attempt < 2) {
        await new Promise((r) => setTimeout(r, 1200));
      }
    }
    setState("failed");
    setMessage(
      lastError instanceof Error && lastError.message && lastError.message !== "Failed to fetch"
        ? lastError.message
        : "We could not confirm your payment yet. If money was deducted, it will be confirmed automatically or refunded. You can also try again.",
    );
  }

  async function pay() {
    setState("opening");
    setMessage("");
    try {
      const pending = prefetchedOrderRef.current;
      prefetchedOrderRef.current = null;
      const created = pending ? await pending.catch(() => createPaymentOrder(target)) : await createPaymentOrder(target);
      if (created.status === "already_paid") {
        if (groupToken || token) router.push("/booking/success");
        else router.refresh();
        return;
      }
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

      <form
        onSubmit={(e) => {
          e.preventDefault();
          const code = couponInput.trim().toUpperCase();
          if (code) void submitCoupon(code);
        }}
        className="mt-4 flex flex-wrap items-center gap-2 max-w-md"
      >
        <input
          type="text"
          aria-label="Coupon code"
          placeholder="Have a coupon code?"
          value={couponInput}
          onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
          maxLength={30}
          disabled={couponBusy || state === "opening" || state === "verifying"}
          className="input h-10 flex-1 min-w-[160px] text-sm uppercase"
        />
        <button
          type="submit"
          className="btn btn-secondary btn-sm h-10"
          disabled={couponBusy || !couponInput.trim() || state === "opening" || state === "verifying"}
        >
          {couponBusy ? "Applying…" : "Apply"}
        </button>
        {activeCoupon && (
          <button
            type="button"
            className="btn btn-ghost btn-sm h-10 text-xs"
            onClick={() => void submitCoupon("")}
            disabled={couponBusy || state === "opening" || state === "verifying"}
          >
            Remove
          </button>
        )}
      </form>
      {couponMsg && (
        <p className={`mt-2 text-xs font-medium ${couponMsg.ok ? "text-success" : "text-danger"}`} role="status">
          {couponMsg.text}
        </p>
      )}
      {!couponMsg && activeCoupon && (
        <p className="mt-2 text-xs font-medium text-success">
          Coupon {activeCoupon.code} applied (−{formatPaise(activeCoupon.discountPaise)}).
        </p>
      )}

      <button type="button" className="btn btn-primary mt-4 w-full sm:w-auto" onClick={pay} disabled={couponBusy || state === "opening" || state === "verifying" || remaining === 0}>
        {state === "verifying" ? "Confirming…" : state === "opening" ? "Opening payment…" : state === "failed" ? `Try again — pay ${formatPaise(currentAdvancePaise)}` : `Pay ${formatPaise(currentAdvancePaise)}`}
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
