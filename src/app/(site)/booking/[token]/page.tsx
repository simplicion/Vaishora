import { Suspense } from "react";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import Link from "next/link";
import type { Metadata } from "next";
import { bookingGroupAccessToken, getBookingByToken, refundEntitlement } from "@/server/bookings";
import { reconcilePendingPaymentForBooking } from "@/server/payments/service";
import { getDesignById, listCategoryBundleRules, listCategoryPlacementRates, listPricingRules } from "@/server/catalog";
import { getSettings } from "@/server/settings";
import { expireStaleHolds } from "@/server/availability";
import { getDb } from "@/server/db";
import { STATUS_LABEL, STATUS_NEXT_STEP } from "@/lib/booking-status";
import { formatPaise } from "@/lib/money";
import { computeDesignPriceSummary } from "@/lib/pricing";
import { formatIstDate, formatIstTime } from "@/lib/time";
import { DesignCard } from "@/components/studio/DesignCard";
import { PaymentPanel } from "@/components/booking/PaymentPanel";
import { CancelBooking } from "@/components/booking/CancelBooking";
import { ReviewForm } from "@/components/booking/ReviewForm";
import { reviewState } from "@/server/reviews";
import { AdaptiveSkeleton } from "@/components/site/AdaptiveSkeleton";
import { TrackMetaPurchase } from "@/components/site/MetaPixel";

export const metadata: Metadata = { title: "Your booking", robots: { index: false, follow: false } };

const CUSTOMER_CANCELLABLE = ["pending_payment", "awaiting_artist_assignment", "awaiting_artist_confirmation", "confirmed"];

async function BookingDetails({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<{ new?: string; pay?: string }> }) {
  await connection();
  const [{ token }, sp] = await Promise.all([params, searchParams]);
  const db = await getDb();
  await expireStaleHolds(db);
  let b = await getBookingByToken(token, db);
  if (!b) notFound();
  if (b.status === "pending_payment" || b.status === "expired") {
    const rec = await reconcilePendingPaymentForBooking(b.id, db);
    if (rec.reconciled) {
      const refreshed = await getBookingByToken(token, db);
      if (refreshed) b = refreshed;
    }
  }
  const [settings, review, design, pricingRules, placementRates, bundleRules] = await Promise.all([
    getSettings(db),
    reviewState(db, b.id),
    getDesignById(b.design_id, db),
    listPricingRules({}, db),
    listCategoryPlacementRates({}, db),
    listCategoryBundleRules({}, db),
  ]);
  const paid = b.paid_paise > 0;
  const confirmedish = ["awaiting_artist_assignment", "awaiting_artist_confirmation", "confirmed", "in_progress", "completed"].includes(b.status);
  const ent = refundEntitlement(b, settings);
  const support = settings.support;
  const startingPricePaise = design
    ? computeDesignPriceSummary(
        {
          id: design.id,
          name: design.name,
          category_slug: design.category_slug,
          region: design.region,
          pricing_mode: design.pricing_mode,
          base_price_paise: design.base_price_paise,
          duration_minutes: design.duration_minutes,
          supported_placements: design.supported_placements,
        },
        pricingRules,
        {
          gst_enabled: settings.gst_enabled,
          gst_rate_bp: settings.gst_rate_bp,
          advance_percent: settings.advance_percent,
          platform_fee_paise: settings.platform_fee_paise,
        },
        { rates: placementRates, bundles: bundleRules },
      ).startingPaise
    : undefined;

  const isPreConfirmPaid =
    b.status === "paid" ||
    b.status === "awaiting_artist_assignment" ||
    b.status === "awaiting_artist_confirmation";
  const displayStatusLabel = isPreConfirmPaid ? "Order confirmed" : STATUS_LABEL[b.status];
  const displayNextStep = isPreConfirmPaid
    ? "Payment received. Your booking is confirmed and scheduled for your selected date and time."
    : STATUS_NEXT_STEP[b.status];

  return (
    <div className="container-v max-w-3xl py-8 md:py-12">
      {paid && confirmedish && (
        <TrackMetaPurchase
          orderCode={b.code}
          params={{
            content_type: "product",
            content_ids: [b.design_slug],
            content_name: b.design_name,
            num_items: 1,
            value: b.total_paise / 100,
            currency: "INR",
          }}
        />
      )}
      {confirmedish && sp.new && (
        <p className="mb-4 rounded-[var(--radius-sm)] bg-success/10 px-4 py-3 text-sm font-semibold text-success" role="status">
          Payment received. Your booking is confirmed.
        </p>
      )}
      {b.status === "pending_payment" && sp.pay === "retry" && (
        <p className="mb-4 rounded-[var(--radius-sm)] border border-rose/40 bg-blush/60 px-4 py-3 text-sm font-medium text-plum-ink" role="status">
          Payment was not completed. Pay the advance below before your hold expires to confirm your booking.
        </p>
      )}
      <p className="text-sm text-muted">Booking ID</p>
      <h1 className="text-4xl md:text-5xl tracking-wide">{b.code}</h1>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <span className="inline-flex items-center gap-2 rounded-full bg-blush px-3 py-1 text-sm font-semibold text-plum">{displayStatusLabel}</span>
        {b.group_id && b.group_code && (
          <Link
            href={`/booking/bulk/${bookingGroupAccessToken(b.group_id)}`}
            className="inline-flex items-center rounded-full border hairline bg-white px-3 py-1 text-xs font-semibold text-plum-ink hover:border-plum"
          >
            Part of order {b.group_code} →
          </Link>
        )}
      </div>
      <p className="mt-3 max-w-xl text-muted">{displayNextStep}</p>

      {b.status === "pending_payment" && (
        <div className="mt-6">
          {b.group_id && b.group_code ? (
            <div className="card p-5 space-y-3 border-plum/25 bg-blush/40">
              <p className="text-sm font-semibold text-plum">Part of order {b.group_code}</p>
              <p className="text-sm text-muted">
                This design was booked together with other designs in one order. Complete the combined advance payment from your order page to confirm all sessions together.
              </p>
              <Link href={`/booking/bulk/${bookingGroupAccessToken(b.group_id)}`} className="btn btn-primary btn-sm">
                Go to order payment →
              </Link>
            </div>
          ) : (
            <PaymentPanel
              token={token}
              advancePaise={b.advance_paise}
              holdExpiresAt={b.hold_expires_at}
              supportWhatsapp={support.whatsapp}
              initialPayHint={sp.pay}
              appliedCoupon={b.coupon_code ? { code: b.coupon_code, discountPaise: b.discount_paise } : null}
            />
          )}
        </div>
      )}

      <div className="mt-8 grid gap-6 sm:grid-cols-[minmax(0,260px)_1fr] sm:items-start">
        {design && (
          <div className="min-w-0">
            <DesignCard design={design} startingPricePaise={startingPricePaise} priority showAddToCart={false} />
          </div>
        )}
        <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-muted">Design</dt>
            <dd className="font-semibold">{b.design_name}</dd>
          </div>
          <div>
            <dt className="text-muted">Date</dt>
            <dd className="font-semibold">{formatIstDate(b.starts_at, true)}</dd>
          </div>
          <div>
            <dt className="text-muted">Time (IST)</dt>
            <dd className="font-semibold">{formatIstTime(b.starts_at)}</dd>
          </div>
          <div>
            <dt className="text-muted">Artist</dt>
            <dd className="font-semibold">{b.artist_name || "Assigned shortly"}</dd>
          </div>
          <div className="sm:col-span-2">
            <dt className="text-muted">Address</dt>
            <dd>
              {b.address_line}, {b.locality}, {b.city}
              {b.landmark ? ` — near ${b.landmark}` : ""}
            </dd>
          </div>
        </dl>
      </div>

      <section className="mt-8 card p-5" aria-label="Payment summary">
        <ul className="space-y-1.5 text-sm">
          {b.items.map((i, k) => (
            <li key={k} className="flex justify-between gap-4">
              <span className="text-muted">{i.label}</span>
              <span>{i.amount_paise < 0 ? "−" : ""}{formatPaise(Math.abs(i.amount_paise))}</span>
            </li>
          ))}
        </ul>
        <div className="mt-3 flex justify-between border-t hairline pt-3 font-semibold">
          <span>Total</span>
          <span>{formatPaise(b.total_paise)}</span>
        </div>
        <div className="mt-1 flex justify-between text-sm">
          <span className="text-muted">Advance {paid ? "paid" : "due now"}</span>
          <span>{formatPaise(paid ? b.paid_paise : b.advance_paise)}</span>
        </div>
        {b.refunded_paise > 0 && (
          <div className="mt-1 flex justify-between text-sm text-success">
            <span>Refund</span>
            <span>{formatPaise(b.refunded_paise)}</span>
          </div>
        )}
        <div className="mt-1 flex justify-between text-sm">
          <span className="text-muted">Payment status</span>
          <span>{b.refunded_paise > 0 ? (b.status === "refunded" ? "Refunded" : "Refund in progress") : paid ? "Paid" : b.status === "expired" || b.status === "cancelled" ? "Not paid" : "Awaiting payment"}</span>
        </div>
        {paid && b.total_paise > b.paid_paise && !["cancelled", "refund_pending", "refunded"].includes(b.status) && (
          <p className="mt-2 text-sm text-muted">Balance of {formatPaise(b.total_paise - b.advance_paise)} is paid to the artist after the session.</p>
        )}
      </section>

      {review === "allowed" && (
        <div id="rate" className="mt-8">
          <ReviewForm token={token} artistName={b.artist_name} />
        </div>
      )}
      {review === "done" && (
        <p className="mt-8 rounded-[var(--radius-sm)] bg-success/10 px-4 py-3 text-sm font-semibold text-success">
          Thank you — your verified review has been published for {b.artist_name ?? "your artist"}.
        </p>
      )}

      <section className="mt-8 space-y-3">
        <h2 className="text-2xl">Need help?</h2>
        <p className="text-sm text-muted">
          Quote your booking ID <span className="font-semibold text-plum-ink">{b.code}</span>.{" "}
          {support.whatsapp && (
            <a className="link" href={`https://wa.me/${support.whatsapp.replace(/\D/g, "")}?text=${encodeURIComponent(`Booking ${b.code}`)}`} target="_blank" rel="noopener">
              WhatsApp us
            </a>
          )}
          {support.whatsapp && " · "}
          <Link className="link" href={`/contact?booking=${b.code}`}>
            Contact support
          </Link>
          {support.hours && <> · {support.hours}</>}
        </p>
        <p className="text-sm text-muted">Keep this page’s link private. Anyone with it can view this booking.</p>
        {CUSTOMER_CANCELLABLE.includes(b.status) && <CancelBooking token={token} refundPaise={ent.amount} paid={paid} />}
      </section>

      {(b.status === "expired" || b.status === "cancelled") && (
        <Link href={`/book/${b.design_slug}`} className="btn btn-primary mt-8">
          Book again
        </Link>
      )}
    </div>
  );
}

export default function BookingPage(props: { params: Promise<{ token: string }>; searchParams: Promise<{ new?: string; pay?: string }> }) {
  return (
    <Suspense fallback={<AdaptiveSkeleton />}>
      <BookingDetails {...props} />
    </Suspense>
  );
}
