import { Suspense } from "react";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import Link from "next/link";
import type { Metadata } from "next";
import { HandIllustration } from "@/components/hand/HandIllustration";
import { PaymentPanel } from "@/components/booking/PaymentPanel";
import { STATUS_LABEL } from "@/lib/booking-status";
import { formatPaise } from "@/lib/money";
import type { Region } from "@/lib/pricing";
import { formatDuration, formatIstDate, formatIstTime } from "@/lib/time";
import { TrackMetaPurchase } from "@/components/site/MetaPixel";
import { expireStaleHolds } from "@/server/availability";
import { getBookingGroupByToken } from "@/server/bookings";
import { reconcilePendingPaymentForGroup } from "@/server/payments/service";
import { getDb } from "@/server/db";
import { getSettings } from "@/server/settings";

export const metadata: Metadata = {
  title: "Booking order",
  robots: { index: false, follow: false },
};

function regionToSide(region: string): "palm" | "back" | "feet" {
  if (region === "feet") return "feet";
  if (region === "back") return "back";
  return "palm";
}

function summarizeGroupStatus(
  paidPaise: number,
  statuses: string[],
): { label: string; description: string } {
  if (statuses.some((s) => s === "pending_payment") && paidPaise === 0) {
    return {
      label: "Payment pending",
      description: "Your slots are temporarily held. Complete the single advance payment below to confirm all bookings together.",
    };
  }
  if (statuses.every((s) => s === "expired")) {
    return {
      label: "Expired",
      description: "The payment window closed and the temporary slot holds were released.",
    };
  }
  if (statuses.every((s) => s === "cancelled")) {
    return {
      label: "Cancelled",
      description: "All bookings in this order have been cancelled.",
    };
  }
  if (statuses.every((s) => s === "completed")) {
    return {
      label: "Completed",
      description: "All sessions in this order are completed. Thank you for choosing VAISHORA.",
    };
  }
  if (statuses.every((s) => s === "confirmed" || s === "in_progress" || s === "completed")) {
    return {
      label: "All confirmed",
      description: "All artists have confirmed your sessions. Open any individual booking below for full details.",
    };
  }
  return {
    label: "Advance paid — coordinating bookings",
    description: "We received your combined advance payment and sent requests to the assigned artists.",
  };
}

async function BulkOrderDetails({
  params,
  searchParams,
}: {
  params: Promise<{ token: string }>;
  searchParams: Promise<{ new?: string; pay?: string }>;
}) {
  await connection();
  const [{ token }, sp] = await Promise.all([params, searchParams]);
  const db = await getDb();
  await expireStaleHolds(db);

  let group = await getBookingGroupByToken(token, db);
  if (!group) notFound();
  if (group.bookings.some((b) => b.status === "pending_payment" || b.status === "expired")) {
    const rec = await reconcilePendingPaymentForGroup(group.id, db);
    if (rec.reconciled) {
      const refreshed = await getBookingGroupByToken(token, db);
      if (refreshed) group = refreshed;
    }
  }

  const settings = await getSettings(db);
  const support = settings.support;
  const hasPendingPayment = group.bookings.some((b) => b.status === "pending_payment");
  const statusInfo = summarizeGroupStatus(
    group.paid_paise,
    group.bookings.map((b) => b.status),
  );
  const primaryLoc = group.bookings[0];
  const balanceRemaining = Math.max(0, group.total_paise - group.paid_paise);

  return (
    <div className="container-v py-6 md:py-12">
      {group.paid_paise > 0 && (
        <TrackMetaPurchase
          orderCode={group.code}
          params={{
            content_type: "product",
            content_ids: group.bookings.map((b) => b.design_slug),
            num_items: group.bookings.length,
            value: group.total_paise / 100,
            currency: "INR",
          }}
        />
      )}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="eyebrow">Booking order</p>
          <h1 className="mt-1 text-4xl md:text-5xl tracking-wide">{group.code}</h1>
          <div className="mt-3 inline-flex items-center gap-2 rounded-full bg-blush px-3 py-1 text-sm font-semibold text-plum">
            {statusInfo.label}
          </div>
          <p className="mt-3 max-w-2xl text-muted">{statusInfo.description}</p>
        </div>
        <Link href="/designs" className="btn btn-secondary btn-sm">
          Book more designs
        </Link>
      </div>

      {hasPendingPayment && group.paid_paise === 0 && (
        <div className="mt-6">
          <PaymentPanel
            groupToken={token}
            advancePaise={group.advance_paise}
            holdExpiresAt={group.hold_expires_at}
            supportWhatsapp={support.whatsapp}
            initialPayHint={sp.pay}
            appliedCoupon={group.coupon_code ? { code: group.coupon_code, discountPaise: group.discount_paise } : null}
          />
        </div>
      )}

      {sp.new === "1" && group.paid_paise > 0 && (
        <div className="mt-6 rounded-[var(--radius-md)] border border-green-700/25 bg-green-50 p-4 text-sm text-green-900" role="status">
          Payment received ({formatPaise(group.paid_paise)}). Each design below has its own booking link for artist updates, cancellation, or review.
        </div>
      )}

      <div className="mt-8 grid gap-6 lg:grid-cols-[1fr_360px] lg:items-start">
        <div className="space-y-4">
          <h2 className="font-display text-2xl text-plum">
            Bookings in this order ({group.bookings.length})
          </h2>

          {group.bookings.map((b, idx) => {
            const side = regionToSide(b.design_region as Region);
            const photo = b.design_photo || b.design_assets.palm_photo || b.design_assets.back_photo || null;
            const art = b.design_assets[side] || b.design_assets.palm || b.design_assets.back || b.design_assets.feet || null;
            return (
              <article key={b.id} className="card p-4 sm:p-5 flex flex-col gap-4 sm:flex-row sm:items-start">
                <div className="relative h-20 w-20 flex-none overflow-hidden rounded-[var(--radius-sm)] border hairline bg-blush/40">
                  {photo ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={photo} alt={b.design_name} className="h-full w-full object-cover" />
                  ) : (
                    <HandIllustration side={side} art={art} className="h-full w-full" />
                  )}
                  <span className="absolute top-1 left-1 grid h-5 min-w-5 place-items-center rounded-full bg-plum px-1 text-[10px] font-bold text-ivory">
                    {idx + 1}
                  </span>
                </div>

                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-muted">{b.code}</p>
                      <h3 className="truncate font-display text-xl text-plum">{b.design_name}</h3>
                    </div>
                    <span className="rounded-full bg-blush px-2.5 py-0.5 text-xs font-semibold text-plum">
                      {STATUS_LABEL[b.status]}
                    </span>
                  </div>

                  <p className="text-sm text-plum-ink">
                    {formatIstDate(b.starts_at, true)} · {formatIstTime(b.starts_at)} – {formatIstTime(b.ends_at)}{" "}
                    <span className="text-xs text-muted">({formatDuration(b.duration_minutes)})</span>
                  </p>
                  <p className="text-xs text-muted">
                    {b.artist_name ? (
                      <>
                        Artist: <strong className="text-plum-ink">{b.artist_name}</strong>
                      </>
                    ) : (
                      "Artist assignment in progress"
                    )}{" "}
                    · {b.people_count} {b.people_count === 1 ? "person" : "people"}
                  </p>
                  {b.special_requirements && (
                    <p className="text-xs text-muted italic">Note: {b.special_requirements}</p>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t hairline">
                    <span className="text-sm font-semibold text-plum">
                      {formatPaise(b.total_paise)}{" "}
                      <span className="text-xs font-normal text-muted">({formatPaise(b.advance_paise)} adv)</span>
                    </span>
                    <Link href={`/booking/${b.token}`} className="btn btn-secondary btn-sm text-xs">
                      Manage / Cancel booking →
                    </Link>
                  </div>
                </div>
              </article>
            );
          })}
        </div>

        <aside className="card p-5 space-y-4">
          <h2 className="font-display text-2xl text-plum">Combined summary</h2>

          {primaryLoc && (
            <div className="rounded-[var(--radius-sm)] bg-blush/40 p-3 text-xs space-y-0.5">
              <p className="font-semibold uppercase tracking-wide text-muted">Event address</p>
              <p className="font-semibold text-plum-ink">{primaryLoc.locality}, {primaryLoc.city}</p>
              <p className="text-muted">{primaryLoc.address_line}</p>
              {primaryLoc.landmark && <p className="text-muted">Landmark: {primaryLoc.landmark}</p>}
            </div>
          )}

          <dl className="space-y-1.5 text-sm border-t hairline pt-3">
            <div className="flex justify-between">
              <dt className="text-muted">Designs subtotal</dt>
              <dd>{formatPaise(group.subtotal_paise)}</dd>
            </div>
            {group.discount_paise > 0 && (
              <div className="flex justify-between text-green-700">
                <dt>Promo discount</dt>
                <dd>−{formatPaise(group.discount_paise)}</dd>
              </div>
            )}
            {group.fee_paise > 0 && (
              <div className="flex justify-between">
                <dt className="text-muted">Platform fee</dt>
                <dd>{formatPaise(group.fee_paise)}</dd>
              </div>
            )}
            {group.tax_paise > 0 && (
              <div className="flex justify-between">
                <dt className="text-muted">GST</dt>
                <dd>{formatPaise(group.tax_paise)}</dd>
              </div>
            )}
            <div className="flex justify-between border-t hairline pt-2 text-base font-semibold text-plum">
              <dt>Combined total</dt>
              <dd>{formatPaise(group.total_paise)}</dd>
            </div>
            <div className="flex justify-between text-sm">
              <dt className="text-muted">Combined advance</dt>
              <dd className="font-semibold text-plum-ink">{formatPaise(group.advance_paise)}</dd>
            </div>
            <div className="flex justify-between text-sm">
              <dt className="text-muted">Paid so far</dt>
              <dd className="font-semibold text-green-700">{formatPaise(group.paid_paise)}</dd>
            </div>
            <div className="flex justify-between text-xs text-muted">
              <dt>Remaining balance</dt>
              <dd>{formatPaise(balanceRemaining)}</dd>
            </div>
          </dl>

          <div className="border-t hairline pt-3 text-xs text-muted space-y-1">
            <p className="font-semibold text-plum-ink">Need help with this order?</p>
            <p>
              Quote <span className="font-semibold text-plum">{group.code}</span>.{" "}
              {support.whatsapp && (
                <a
                  className="link"
                  href={`https://wa.me/${support.whatsapp.replace(/\D/g, "")}?text=${encodeURIComponent(`Order ${group.code}`)}`}
                  target="_blank"
                  rel="noopener"
                >
                  WhatsApp us
                </a>
              )}
              {support.whatsapp && " · "}
              <Link className="link" href={`/contact?booking=${group.code}`}>
                Contact support
              </Link>
            </p>
            <p>Keep this page&apos;s link private — anyone with it can view your bookings.</p>
          </div>
        </aside>
      </div>
    </div>
  );
}

export default function BulkBookingPage(props: {
  params: Promise<{ token: string }>;
  searchParams: Promise<{ new?: string; pay?: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="container-v py-10 space-y-4">
          <div className="sk h-10 w-64 rounded-[var(--radius-sm)]" />
          <div className="sk h-60 w-full rounded-[var(--radius-md)]" />
        </div>
      }
    >
      <BulkOrderDetails {...props} />
    </Suspense>
  );
}
